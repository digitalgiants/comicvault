FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y \
    build-essential \
    libpq-dev \
    postgresql-client \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Run as an ordinary user. In compose the source is bind-mounted read-only and /app/uploads is a volume
# that must be owned by this uid (see README).
RUN useradd --system --uid 10001 --user-group --no-create-home app \
    && mkdir -p /app/uploads \
    && chown app:app /app/uploads

COPY . .
USER app

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
