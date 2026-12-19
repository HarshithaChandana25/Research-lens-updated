/**
 * ResearchLens Authentication Service
 * Connects registration, login, session verification, profile updates, and logout to FastAPI /api/auth.
 */

import {
  clearAuthSession,
  getAuthToken,
  getRefreshToken,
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
    saveAuthSession(result.access_token, result.user, result.refresh_token || null)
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
    saveAuthSession(result.access_token, result.user, result.refresh_token || null)
  }

  return result
}

export async function fetchCurrentUser() {
  const token = getAuthToken()
  if (!token) return null

  const user = await requestJson('/api/auth/me', {
    method: 'GET',
  })
  saveAuthSession(getAuthToken() || token, user, getRefreshToken() || null)
  return user
}

export async function updateUserProfile(fullName) {
  const user = await requestJson('/api/auth/me', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ full_name: fullName }),
  })
  saveAuthSession(getAuthToken(), user, getRefreshToken() || null)
  return user
}

export async function logoutUser() {
  const token = getAuthToken()
  if (token) {
    requestJson('/api/auth/logout', {
      method: 'POST',
      skipUnauthorizedHandler: true,
    }).catch(() => {})
  }
  clearAuthSession()
}

export function getCachedSession() {
  const token = getAuthToken()
  const user = getStoredAuthUser()
  return token && user ? { token, user } : null
}
