import React, { useState } from 'react'
import { AlertCircle, CheckCircle2, LoaderCircle, Lock, Mail, User, X } from 'lucide-react'
import { loginUser, registerUser } from '../services/authService'

export default function AuthModal({ initialMode = 'login', onClose, onAuthSuccess }) {
  const [mode, setMode] = useState(initialMode) // 'login' | 'register'
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (loading) return

    setError('')
    setNotice('')
    setLoading(true)

    try {
      if (mode === 'register') {
        const res = await registerUser({ fullName, email, password })
        if (res.access_token && res.user) {
          onAuthSuccess?.(res.user, 'Account created and signed in.')
          onClose?.()
        } else {
          setNotice(
            res.email_confirmation_required
              ? 'Registration succeeded. Please confirm your email address, then sign in.'
              : 'Registration succeeded. You can now sign in.',
          )
          setMode('login')
        }
      } else {
        const res = await loginUser({ email, password })
        if (res.user) {
          onAuthSuccess?.(res.user, `Signed in as ${res.user.full_name || res.user.email}.`)
          onClose?.()
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
      <div className="modal-card auth-modal">
        <div className="modal-header">
          <div className="modal-title-wrap">
            <div className="modal-icon"><Lock size={17} /></div>
            <div>
              <h3 id="auth-modal-title">
                {mode === 'login' ? 'Sign In to ResearchLens' : 'Create ResearchLens Account'}
              </h3>
              <p>Authenticate with Supabase to save papers, analyses, collections, and notes.</p>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close authentication modal">
            <X size={17} />
          </button>
        </div>

        <div className="citation-tabs">
          <button
            type="button"
            className={`citation-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => { setMode('login'); setError(''); setNotice('') }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`citation-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => { setMode('register'); setError(''); setNotice('') }}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="status-banner error" role="alert" style={{ marginBottom: 12 }}>
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="status-banner success" role="status" style={{ marginBottom: 12 }}>
            <CheckCircle2 size={15} />
            <span>{notice}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === 'register' && (
            <div className="form-group">
              <label htmlFor="auth-full-name"><User size={13} /> Full Name</label>
              <input
                id="auth-full-name"
                type="text"
                placeholder="Dr. Ada Lovelace"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                disabled={loading}
              />
            </div>
          )}

          <div className="form-group">
            <label htmlFor="auth-email"><Mail size={13} /> Email Address</label>
            <input
              id="auth-email"
              type="email"
              placeholder="researcher@university.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label htmlFor="auth-password"><Lock size={13} /> Password</label>
            <input
              id="auth-password"
              type="password"
              placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'}
              minLength={mode === 'register' ? 6 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn secondary" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={loading}>
              {loading && <LoaderCircle size={15} className="spin" />}
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
