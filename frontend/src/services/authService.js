/**
 * ResearchLens Authentication Service
 * Connects registration, login, session verification, and logout to FastAPI /api/auth.
 */

import {
  clearAuthSession,
  getAuthToken,
  getStoredAuthUser,
  requestJson,
  saveAuthSession,
} from './api'

export async function registerUser({ fullName, email, password }) {
  const result = await requestJson('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      full_name: fullName,
      email,
      password,
    }),
    auth: false,
    skipUnauthorizedHandler: true,
  })

  if (result.access_token && result.user) {
    saveAuthSession(result.access_token, result.user)
  }

  return result
}

export async function loginUser({ email, password }) {
  const result = await requestJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    auth: false,
    skipUnauthorizedHandler: true,
  })

  if (result.access_token && result.user) {
    saveAuthSession(result.access_token, result.user)
  }

  return result
}

export async function fetchCurrentUser() {
  const token = getAuthToken()
  if (!token) return null

  const user = await requestJson('/api/auth/me', {
    method: 'GET',
  })
  saveAuthSession(token, user)
  return user
}

export function logoutUser() {
  clearAuthSession()
}

export function getCachedSession() {
  const token = getAuthToken()
  const user = getStoredAuthUser()
  return token && user ? { token, user } : null
}
