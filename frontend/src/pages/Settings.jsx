import React, { useState, useEffect } from 'react'
import {
  Settings as SettingsIcon,
  Server,
  Database,
  Shield,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Trash2,
  User,
  Save,
  LoaderCircle,
} from 'lucide-react'
import {
  getApiBaseUrl,
  setApiBaseUrl,
  checkBackendHealth,
} from '../services/api'
import { updateUserProfile } from '../services/authService'
import { getSettings, saveSettings } from '../services/storageService'

export default function Settings({
  authUser = null,
  onOpenAuth,
  onLogout,
  onUserUpdated,
  onToast,
}) {
  const [userSettings, setUserSettings] = useState(getSettings())
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl())
  const [profileName, setProfileName] = useState(authUser?.full_name || '')
  const [savingProfile, setSavingProfile] = useState(false)
  const [testingHealth, setTestingHealth] = useState(false)
  const [healthResult, setHealthResult] = useState(null)
  const [storageUsage, setStorageUsage] = useState({ usedKb: 0, itemsCount: 0 })

  useEffect(() => {
    setProfileName(authUser?.full_name || '')
  }, [authUser])

  useEffect(() => {
    runHealthCheck()
    calculateStorage()
  }, [])

  const calculateStorage = () => {
    let total = 0
    let count = 0
    for (const key in localStorage) {
      if (Object.prototype.hasOwnProperty.call(localStorage, key)) {
        total += localStorage[key].length * 2
        count++
      }
    }
    setStorageUsage({
      usedKb: (total / 1024).toFixed(1),
      itemsCount: count,
    })
  }

  const runHealthCheck = async () => {
    setTestingHealth(true)
    const result = await checkBackendHealth()
    setHealthResult(result)
    setTestingHealth(false)
  }

  const handleSaveApiUrl = () => {
    setApiBaseUrl(apiUrl)
    runHealthCheck()
    onToast?.(`API Base URL updated to "${apiUrl}".`)
  }

  const handleUpdateProfile = async (e) => {
    e.preventDefault()
    if (!profileName.trim() || savingProfile) return
    setSavingProfile(true)
    try {
      const updated = await updateUserProfile(profileName.trim())
      onUserUpdated?.(updated)
      onToast?.('Profile name updated.')
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Unable to update profile.')
    } finally {
      setSavingProfile(false)
    }
  }

  const handleUpdateSetting = (key, value) => {
    const updated = { ...userSettings, [key]: value }
    setUserSettings(updated)
    saveSettings(updated)
    onToast?.('Settings updated.')
  }

  const handleClearCache = () => {
    if (window.confirm('Clear browser preferences and local highlights? (Supabase data is unaffected)')) {
      const token = localStorage.getItem('researchlens_access_token')
      const refresh = localStorage.getItem('researchlens_refresh_token')
      const user = localStorage.getItem('researchlens_auth_user')
      localStorage.clear()
      if (token) localStorage.setItem('researchlens_access_token', token)
      if (refresh) localStorage.setItem('researchlens_refresh_token', refresh)
      if (user) localStorage.setItem('researchlens_auth_user', user)
      calculateStorage()
      onToast?.('Browser local preferences cleared.')
      window.location.reload()
    }
  }

  const services = healthResult?.details?.services || {}

  return (
    <div className="settings-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><SettingsIcon size={14} /> PLATFORM CONFIGURATION &amp; ACCOUNT</div>
          <h2>Settings &amp; Backend Integrations</h2>
          <p>
            Configure the FastAPI backend URL, manage your Supabase profile and session,
            and inspect live integration readiness.
          </p>
        </div>
      </div>

      <div className="settings-grid">
        <div className="panel settings-card">
          <div className="panel-title">
            <div>
              <h3>Supabase Account &amp; Profile</h3>
              <p>Authentication via FastAPI <code>/api/auth/*</code></p>
            </div>
            <User size={16} />
          </div>

          {authUser ? (
            <>
              <div className="setting-field-row">
                <div>
                  <b>{authUser.full_name || 'Authenticated User'}</b>
                  <small>{authUser.email}</small>
                </div>
                <button className="btn secondary small-btn" onClick={onLogout}>Sign Out</button>
              </div>
              <form onSubmit={handleUpdateProfile} className="input-with-button" style={{ marginTop: 12 }}>
                <input
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Display name..."
                  required
                />
                <button type="submit" className="btn primary small-btn" disabled={savingProfile}>
                  {savingProfile ? <LoaderCircle size={13} className="spin" /> : <Save size={13} />}
                  Save Name
                </button>
              </form>
            </>
          ) : (
            <div className="setting-field-row">
              <div>
                <b>Not Signed In</b>
                <small>Sign in to save papers, analyses, collections, and notes to Supabase</small>
              </div>
              <button className="btn primary small-btn" onClick={onOpenAuth}>Sign In / Register</button>
            </div>
          )}

          <div className="setting-field-row" style={{ marginTop: 12 }}>
            <div>
              <b>Default Citation Format</b>
              <small>Used in Citation Modal</small>
            </div>
            <select
              value={userSettings.citationStyle || 'IEEE'}
              onChange={(e) => handleUpdateSetting('citationStyle', e.target.value)}
            >
              <option value="IEEE">IEEE Format</option>
              <option value="APA">APA 7th Edition</option>
              <option value="MLA">MLA 9th Edition</option>
              <option value="Chicago">Chicago Manual</option>
              <option value="BibTeX">BibTeX Entry</option>
            </select>
          </div>
        </div>

        <div className="panel settings-card">
          <div className="panel-title">
            <div>
              <h3>FastAPI Backend Connection</h3>
              <p>REST API powering PyMuPDF, Gemini AI, and Supabase</p>
            </div>
            <Server size={16} />
          </div>

          <div className="setting-field-col">
            <label>Backend API Base URL:</label>
            <div className="input-with-button">
              <input
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                placeholder="http://127.0.0.1:8000"
              />
              <button className="btn primary small-btn" onClick={handleSaveApiUrl}>Save URL</button>
            </div>
          </div>

          <div className="health-status-box">
            <div className="health-top">
              <b>Connection Status:</b>
              <button className="btn secondary small-btn" onClick={runHealthCheck} disabled={testingHealth}>
                <RefreshCw size={13} className={testingHealth ? 'spin' : ''} />
                {testingHealth ? 'Testing...' : 'Test Connection'}
              </button>
            </div>

            {healthResult?.online ? (
              <div className="health-badge-row online">
                <CheckCircle2 size={16} />
                <span>FastAPI Service Online at {healthResult.url} (v{healthResult.details?.version || '2.1.0'})</span>
              </div>
            ) : (
              <div className="health-badge-row offline">
                <AlertCircle size={16} />
                <span>Backend Offline at {healthResult?.url || apiUrl}.</span>
              </div>
            )}
          </div>
        </div>

        <div className="panel settings-card full-width">
          <div className="panel-title">
            <div>
              <h3>Backend Integration Matrix</h3>
              <p>Live endpoints and environment readiness reported by <code>/api/health</code></p>
            </div>
            <Shield size={16} />
          </div>

          <div className="readiness-table-wrap">
            <table className="readiness-table">
              <thead>
                <tr>
                  <th>Component</th>
                  <th>Endpoints</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><b>PyMuPDF Extraction</b></td>
                  <td><code>POST /api/pdf/upload</code></td>
                  <td><span className={healthResult?.online && authUser ? 'badge-ready' : 'badge-offline'}>{!healthResult?.online ? 'Backend Offline' : (authUser ? 'Authenticated & Ready' : 'Sign In Required')}</span></td>
                </tr>
                <tr>
                  <td><b>Gemini AI Analysis &amp; Intelligence</b></td>
                  <td><code>POST /api/analysis/</code>, <code>/stream</code>, <code>/api/gaps</code>, <code>/api/literature-review</code>, <code>/api/assistant/chat</code></td>
                  <td>
                    <span className={healthResult?.online && services.gemini_configured && authUser ? 'badge-ready' : 'badge-offline'}>
                      {!healthResult?.online ? 'Backend Offline' : (!services.gemini_configured ? 'API Key Missing' : (authUser ? 'Authenticated & Configured' : 'Sign In Required'))}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td><b>Supabase Auth &amp; Library</b></td>
                  <td><code>/api/auth/*</code>, <code>/api/papers/*</code>, <code>/api/analyses/*</code>, <code>/api/collections/*</code>, <code>/api/notes/*</code>, <code>/api/comparisons/*</code>, <code>/api/relationships/*</code>, <code>/api/trends/</code></td>
                  <td>
                    <span className={authUser ? 'badge-ready' : 'badge-offline'}>
                      {authUser ? 'Authenticated' : (services.supabase_configured ? 'Configured (Sign In Required)' : 'Supabase Key Missing')}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel settings-card full-width">
          <div className="panel-title">
            <div>
              <h3>Browser Preferences Storage</h3>
              <p>Used only for non-sensitive UI preferences and local highlights</p>
            </div>
            <Database size={16} />
          </div>

          <div className="storage-stats-row">
            <div className="storage-metric">
              <b>{storageUsage.usedKb} KB</b>
              <span>Local Preferences Used</span>
            </div>
            <div className="storage-metric">
              <b>{storageUsage.itemsCount} Keys</b>
              <span>Active Entries</span>
            </div>
            <button className="btn secondary danger-btn" onClick={handleClearCache}>
              <Trash2 size={14} /> Clear Browser Preferences
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
