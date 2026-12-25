# comic-scraper

UPC/EAN-5 comic issue lookup against the [Metron](https://metron.cloud) API. It is an API only; ComicVault provides the scanning UI.

## Run with Docker

```bash
cp .env.example .env          # fill in METRON_USERNAME / METRON_PASSWORD / DB_PASSWORD
docker compose up --build
```

Service listens on `http://localhost:9095`.

```bash
curl "http://localhost:9095/lookup/75960608612100?ean5=00121"
```

## Rate limiting

`MetronClient` now has a `RateLimiter` (`metron/ratelimit.py`, sliding-window, thread-safe) built in — capped at 18 calls/minute by default (`metron_max_calls_per_minute` in `config.py`), a bit under Metron's documented 20/minute burst limit to leave headroom. This applies to *all* Metron traffic, not just batch requests, since a single item can already need 2 calls (concatenated code, then bare-UPC fallback) and a full 20-item batch of never-before-seen comics could need up to 40. The backend endpoint processes batch items sequentially and yields each result as it completes, so the rate limiter naturally paces the whole stream; a fully uncached 20-item batch can take a couple of minutes; that's expected and why results stream in incrementally instead of appearing all at once.

## Run the CLI directly

```bash
docker compose run --rm app lookup 75960608612100 00121
```

## Local dev without Docker

```bash
uv sync
uv run comic-scraper lookup 75960608612100 00121
```

## Notes / known scaffold simplifications

- No `uv.lock` is committed yet — run `uv lock` locally once and commit it, then switch the Dockerfile's `uv sync` calls to `uv sync --frozen` for reproducible builds.
- The dev override runs `uvicorn` directly via `/app/.venv/bin/python -m uvicorn ... --reload`, not `uv run uvicorn ...`. `uv run` re-syncs (rebuilds/reinstalls) the editable `comic-scraper` package on every invocation, which raced against uvicorn's `--reload` supervisor spawning its worker subprocess and left the worker unable to import `comic_scraper` (`ModuleNotFoundError`) even though the parent process had just reinstalled it. Invoking the venv's Python directly, with `PYTHONPATH=/app/src` set explicitly, sidesteps that race.
- **SELinux**: on a host with SELinux enforcing (e.g. RHEL), the `./src:/app/src` bind mount in `docker-compose.override.yml` must carry the `:Z` suffix (already set) so Docker relabels the directory for exclusive container access — without it, SELinux denies the read with errors like `--reload-dir: Path '/app/src' is not readable`, even though the Unix permission bits look completely normal. If you bind-mount any other host path in the future, it needs the same treatment.
- The Postgres password is a plain env var (`DB_PASSWORD` in `.env`), not a Docker secret. Compose's `secrets:` only enforces file permissions/ownership under Swarm — in plain `docker compose up` those settings are ignored, the secret is just a bind-mounted file, and Compose's `secrets:` block has no mount-option syntax to add `:z`/`:Z` for SELinux. Not worth that combination of platform-dependent breakage for a local-dev-only credential; revisit with a real secrets manager if this ever runs in Swarm/K8s.
- The app takes discrete `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_HOST` / `POSTGRES_DB` env vars and assembles the DB connection string in Python via SQLAlchemy's `URL.create()` (`config.py`), rather than interpolating `${DB_PASSWORD}` directly into a `postgresql://user:pass@host/db`-style string in YAML. A password containing URL-reserved characters (`@`, `#`, `%`, etc.) breaks naive string concatenation — an `@` inside the password gets misread as the userinfo/host separator, so part of the password silently becomes the "hostname" and DNS resolution fails with a garbled name. `URL.create()` percent-encodes each component correctly regardless of what characters the password contains.
- **UPC lookup strategy**: Metron stores the base UPC and EAN-5 supplement concatenated as one string in `Issue.upc` (and per-variant in `Variant.upc`), not as two separate fields — confirmed against real data. `UpcLookupService._find_issue()` queries with `upc12 + ean5` concatenated first; if that finds nothing (community-entered records are inconsistent, or the comic is old enough to predate the EAN-5 supplement entirely) it falls back to the bare 12-digit UPC alone. `_match_variant()` then checks the same concatenated code against each `Variant.upc` to identify the specific cover/printing, independent of which query actually found the issue.
- **`LookupResult` fields beyond the core UPC match**: `series_volume`, `publisher_name`, `store_date`, `writers`, `pencillers`, `inkers`, `colorists`, and the full raw `credits` list (creator + every role Metron attached) are all populated from fields Metron's API already returns — nothing new is being inferred. Role-based fields (`writers`/`pencillers`/`inkers`/`colorists`/`cover_artists`) use case-insensitive *substring* matching against whatever role names Metron actually returns (e.g. `"pencil"` matches `"Penciller"`, `"color"` matches `"Colorist"`), since I don't have the exact enumerated role vocabulary confirmed — check the raw `credits` field, or `GET /api/role/` against your own Metron account, if a role doesn't show up as expected. All of these new fields are optional with empty/`None` defaults specifically so rows cached before this change still validate on a cache hit instead of 500ing.
