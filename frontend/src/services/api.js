/**
 * ResearchLens API Client
 * Centralized API configuration, Bearer token + refresh persistence, request cancellation,
 * upload progress helpers, and error handling for the FastAPI backend.
 */

const ENV_API_URL =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
    ? String(import.meta.env.VITE_API_BASE_URL).trim().replace(/\/$/, '')
    : ''

export const DEFAULT_API_BASE_URL = ENV_API_URL || 'http://127.0.0.1:8000'
const API_URL_STORAGE_KEY = 'researchlens_api_url'
const AUTH_TOKEN_KEY = 'researchlens_access_token'
const AUTH_REFRESH_KEY = 'researchlens_refresh_token'
const AUTH_USER_KEY = 'researchlens_auth_user'

let unauthorizedHandler = null
let refreshInFlight = null

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

export function registerUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null
}

export function getApiBaseUrl() {
  try {
    const custom = localStorage.getItem(API_URL_STORAGE_KEY)
    if (custom && custom.trim()) return custom.trim().replace(/\/$/, '')
  } catch {
    // Storage unavailable
  }
  return DEFAULT_API_BASE_URL
}

export function setApiBaseUrl(url) {
  try {
    if (!url) {
      localStorage.removeItem(API_URL_STORAGE_KEY)
    } else {
      localStorage.setItem(API_URL_STORAGE_KEY, url.trim().replace(/\/$/, ''))
    }
  } catch (e) {
    console.error('Failed to set API base URL:', e)
  }
}

export function getAuthToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || sessionStorage.getItem(AUTH_TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function getRefreshToken() {
  try {
    return localStorage.getItem(AUTH_REFRESH_KEY) || sessionStorage.getItem(AUTH_REFRESH_KEY) || ''
  } catch {
    return ''
  }
}

export function getStoredAuthUser() {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY) || sessionStorage.getItem(AUTH_USER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function saveAuthSession(token, user, refreshToken = null) {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token)
    }
    if (refreshToken) {
      localStorage.setItem(AUTH_REFRESH_KEY, refreshToken)
    }
    if (user) {
      localStorage.setItem(AUTH_USER_KEY, JSON.stringify({
        id: user.id,
        email: user.email || null,
        full_name: user.full_name || null,
      }))
    }
  } catch (e) {
    console.error('Failed to persist auth session:', e)
  }
}

export function clearAuthSession() {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY)
    localStorage.removeItem(AUTH_REFRESH_KEY)
    localStorage.removeItem(AUTH_USER_KEY)
    sessionStorage.removeItem(AUTH_TOKEN_KEY)
    sessionStorage.removeItem(AUTH_REFRESH_KEY)
    sessionStorage.removeItem(AUTH_USER_KEY)
  } catch {
    // Ignore storage errors
  }
}

export async function checkBackendHealth() {
  const baseUrl = getApiBaseUrl()
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 3500)

  try {
    const res = await fetch(`${baseUrl}/api/health`, {
      method: 'GET',
      signal: controller.signal,
    })
    clearTimeout(timeoutId)
    if (res.ok) {
      const data = await res.json()
      return { online: true, url: baseUrl, details: data }
    }
    return { online: false, url: baseUrl, status: res.status }
  } catch (err) {
    clearTimeout(timeoutId)
    return { online: false, url: baseUrl, error: err.message || 'Connection refused' }
  }
}

function buildRequestHeaders(options = {}) {
  const headers = new Headers(options.headers || {})
  const includeAuth = options.auth !== false
  if (includeAuth) {
    const token = getAuthToken()
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`)
    }
  }
  return headers
}

async function tryRefreshSession() {
  if (refreshInFlight) return refreshInFlight
  const refreshToken = getRefreshToken()
  if (!refreshToken) return false

  refreshInFlight = (async () => {
    try {
      const baseUrl = getApiBaseUrl()
      const res = await fetch(`${baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      })
      if (!res.ok) return false
      const data = await res.json()
      if (data?.access_token && data?.user) {
        saveAuthSession(data.access_token, data.user, data.refresh_token || refreshToken)
        return true
      }
      return false
    } catch {
      return false
    } finally {
      refreshInFlight = null
    }
  })()

  return refreshInFlight
}

export async function performFetch(endpoint, options = {}, timeoutMs = 60000, timeoutMessage = 'Request timed out', _retried = false) {
  const baseUrl = getApiBaseUrl()
  const url = endpoint.startsWith('http') ? endpoint : `${baseUrl}${endpoint}`
  const controller = new AbortController()
  const externalSignal = options.signal

  if (externalSignal) {
    if (externalSignal.aborted) {
      throw new ApiError('Request cancelled.', 499)
    }
    externalSignal.addEventListener('abort', () => controller.abort(), { once: true })
  }

  let timedOut = false
  const timeoutId = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  const { auth: _authFlag, skipUnauthorizedHandler: _skip401, signal: _sig, ...fetchOptions } = options
  const headers = buildRequestHeaders(options)

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      headers,
      signal: controller.signal,
    })
    clearTimeout(timeoutId)

    if (
      response.status === 401 &&
      !_retried &&
      options.auth !== false &&
      !options.skipUnauthorizedHandler &&
      !String(endpoint).startsWith('/api/auth/refresh')
    ) {
      const refreshed = await tryRefreshSession()
      if (refreshed) {
        return performFetch(endpoint, options, timeoutMs, timeoutMessage, true)
      }
    }

    return response
  } catch (error) {
    clearTimeout(timeoutId)
    if (error?.name === 'AbortError') {
      if (timedOut) throw new ApiError(timeoutMessage, 408)
      throw new ApiError('Request cancelled.', 499)
    }
    if (error instanceof TypeError) {
      throw new ApiError(
        `Unable to reach the ResearchLens backend at ${baseUrl}. Ensure FastAPI is running on port 8000.`,
        0,
      )
    }
    throw error
  }
}

function handleErrorResponse(response, data, rawText, options) {
  const detail = typeof data?.detail === 'string' ? data.detail : null

  if (response.status === 401 && options.auth !== false && !options.skipUnauthorizedHandler) {
    clearAuthSession()
    unauthorizedHandler?.(detail || 'Your session has expired. Please sign in again.')
  }

  if (response.status === 502 || response.status === 503) {
    throw new ApiError(
      detail || `The backend service is temporarily unavailable (HTTP ${response.status}). Please try again later.`,
      response.status,
      data,
    )
  }

  throw new ApiError(
    detail || (typeof data === 'string' ? data : rawText || `Request failed (${response.status})`),
    response.status,
    data,
  )
}

export async function requestJson(endpoint, options = {}, timeoutMs = 60000, timeoutMessage = 'Request timed out') {
  const response = await performFetch(endpoint, options, timeoutMs, timeoutMessage)
  const text = await response.text()

  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      if (!response.ok) {
        handleErrorResponse(response, null, text, options)
      }
      throw new ApiError(`Server returned invalid JSON response (${response.status}).`, response.status)
    }
  }

  if (!response.ok) {
    handleErrorResponse(response, data, text, options)
  }

  return data
}

export async function requestText(endpoint, options = {}, timeoutMs = 60000, timeoutMessage = 'Request timed out') {
  const response = await performFetch(endpoint, options, timeoutMs, timeoutMessage)
  const text = await response.text()

  if (!response.ok) {
    let data = null
    try {
      data = JSON.parse(text)
    } catch {
      // Non-JSON error body
    }
    handleErrorResponse(response, data, text, options)
  }

  return text
}

export async function uploadFormWithProgress(
  endpoint,
  formData,
  onProgress = null,
  timeoutMs = 90000,
  timeoutMessage = 'Upload timed out.',
  _retried = false,
) {
  const baseUrl = getApiBaseUrl()
  const url = endpoint.startsWith('http') ? endpoint : `${baseUrl}${endpoint}`

  const sendOnce = () => new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url, true)
    xhr.timeout = timeoutMs

    const token = getAuthToken()
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    }

    if (typeof onProgress === 'function') {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)))
        }
      }
    }

    xhr.onload = () => {
      if (typeof onProgress === 'function') onProgress(100)
      let data = null
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null
      } catch {
        // Non-JSON response
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ ok: true, status: xhr.status, data })
        return
      }
      const detail = typeof data?.detail === 'string' ? data.detail : null
      resolve({ ok: false, status: xhr.status, data, detail })
    }

    xhr.onerror = () => {
      reject(new ApiError(
        `Unable to reach the ResearchLens backend at ${baseUrl}. Ensure FastAPI is running on port 8000.`,
        0,
      ))
    }

    xhr.ontimeout = () => {
      reject(new ApiError(timeoutMessage, 408))
    }

    xhr.send(formData)
  })

  const result = await sendOnce()
  if (result.ok) return result.data

  if (result.status === 401 && !_retried) {
    const refreshed = await tryRefreshSession()
    if (refreshed) {
      return uploadFormWithProgress(endpoint, formData, onProgress, timeoutMs, timeoutMessage, true)
    }
    clearAuthSession()
    unauthorizedHandler?.(result.detail || 'Authentication required. Please sign in.')
  }

  throw new ApiError(result.detail || `Upload failed (${result.status})`, result.status, result.data)
}
