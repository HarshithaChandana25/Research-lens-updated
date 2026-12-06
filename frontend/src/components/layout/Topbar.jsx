import React, { useState, useEffect } from 'react'
import { Menu, ChevronRight, Search, LogIn, LogOut } from 'lucide-react'
import { checkBackendHealth } from '../../services/api'

export default function Topbar({
  currentPage,
  searchQuery,
  onSearchChange,
  onOpenMobile,
  onToast,
  onNavigate,
  authUser = null,
  onOpenAuth,
  onLogout,
}) {
  const [backendStatus, setBackendStatus] = useState({ checked: false, online: false })

  useEffect(() => {
    let mounted = true
    checkBackendHealth().then(status => {
      if (mounted) setBackendStatus({ checked: true, online: status.online })
    })
    return () => { mounted = false }
  }, [])

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          className="icon-btn menu-btn"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
        >
          <Menu size={20} />
        </button>

        <div className="crumb">
          <span>Workspace</span>
          <ChevronRight size={14} />
          <b>{currentPage}</b>
        </div>
      </div>

      <div className="top-actions">
        <div className="global-search">
          <Search size={15} />
          <input
            placeholder="Search papers, methods, topics..."
            value={searchQuery}
            onChange={e => {
              onSearchChange(e.target.value)
              if (currentPage !== 'Discover Papers' && e.target.value) {
                onNavigate('Discover Papers')
              }
            }}
          />
          <kbd>⌘ K</kbd>
        </div>

        <button
          className={`backend-pill ${backendStatus.online ? 'online' : 'demo'}`}
          onClick={() => {
            onNavigate('Settings')
            onToast?.(
              backendStatus.online
                ? 'Backend connected: FastAPI service is reachable.'
                : 'FastAPI backend is offline. Check Settings for connection details.',
            )
          }}
          title={backendStatus.online ? 'FastAPI Backend Online' : 'FastAPI Backend Offline'}
        >
          <span className="status-dot" />
          <span>{backendStatus.online ? 'FastAPI Online' : 'Backend Offline'}</span>
        </button>

        {authUser ? (
          <button
            className="btn secondary small-btn"
            onClick={onLogout}
            title={`Signed in as ${authUser.email}`}
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        ) : (
          <button
            className="btn primary small-btn"
            onClick={() => onOpenAuth?.('login')}
          >
            <LogIn size={14} />
            <span>Sign In</span>
          </button>
        )}
      </div>
    </header>
  )
}
