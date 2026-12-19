export const env = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api',
  useApi: import.meta.env.VITE_USE_API === 'true',
  proxyTarget: 'http://127.0.0.1:8000',
}
