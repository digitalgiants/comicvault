import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000',
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

// ComicVine serves several sizes of each cover and we store the "original" link. Swap in a smaller one at
// display time, so saved links never need rewriting. (Its "medium" is larger than its "large".)
const COMICVINE_ORIGINAL = /^(https:\/\/comicvine\.gamespot\.com\/a\/uploads\/)original\//

export function resolveImageUrl(path: string | null, size: 'thumb' | 'full' = 'thumb'): string | null {
  if (!path) return null
  if (/^https?:\/\//.test(path)) {
    return path.replace(COMICVINE_ORIGINAL, `$1${size === 'full' ? 'scale_large' : 'scale_small'}/`)
  }
  const baseURL = api.defaults.baseURL || ''
  return `${baseURL}${path}`
}

export default api
