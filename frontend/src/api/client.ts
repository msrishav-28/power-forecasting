import type { TokenResponse } from '../lib/contracts'
import axios from 'axios'

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000',
  timeout: 15000,
})

const tokenKey = 'powergrid-operator-token'
const usernameKey = 'powergrid-operator-username'
const expiryKey = 'powergrid-operator-expiry'
let unauthorized: (() => void) | undefined

export function registerUnauthorized(handler: () => void) {
  unauthorized = handler
  return () => {
    if (unauthorized === handler) unauthorized = undefined
  }
}

export function saveSession(session?: TokenResponse) {
  try {
    if (session) {
      sessionStorage.setItem(usernameKey, session.username)
      sessionStorage.setItem(expiryKey, session.expires_at)
      sessionStorage.setItem(tokenKey, session.access_token)
    } else {
      for (const key of [tokenKey, usernameKey, expiryKey]) sessionStorage.removeItem(key)
    }
  } catch {
    if (session) throw new Error('Session storage unavailable')
  }
}

export function readSession() {
  try {
    const token = sessionStorage.getItem(tokenKey)
    const username = sessionStorage.getItem(usernameKey)
    const expiry = Date.parse(sessionStorage.getItem(expiryKey) ?? '')
    if (token && username && expiry > Date.now()) return { token, username, expiry }
  } catch {
    // Snapshots remain available with storage disabled.
  }
  return null
}

apiClient.interceptors.request.use(config => {
  const session = readSession()
  if (session && config.url !== '/api/auth/login') config.headers.Authorization = 'Bearer ' + session.token
  return config
})

apiClient.interceptors.response.use(undefined, error => {
  if (axios.isAxiosError(error) && error.response?.status === 401 && error.config?.url !== '/api/auth/login') {
    const current = readSession()
    // Ignore late responses from a previous operator session.
    if (!current || error.config?.headers.Authorization === 'Bearer ' + current.token) {
      saveSession()
      unauthorized?.()
    }
  }
  return Promise.reject(error)
})
