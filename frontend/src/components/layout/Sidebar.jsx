import React from 'react'
import {
  BrainCircuit,
  LayoutDashboard,
  Compass,
  UploadCloud,
  Library,
  Bookmark,
  FileText,
  MessageSquare,
  Target,
  CheckCircle2,
  GitCompareArrows,
  Network,
  Share2,
  BookOpenCheck,
  Clock3,
  StickyNote,
  Settings,
  ChevronRight,
  Sparkles,
  LogIn,
  LogOut,
  X,
} from 'lucide-react'

export const NAVIGATION_STRUCTURE = [
  {
    group: 'WORKSPACE',
    items: [
      { id: 'Dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'Discover Papers', label: 'Discover Papers', icon: Compass },
      { id: 'Upload Papers', label: 'Upload Papers', icon: UploadCloud },
      { id: 'My Library', label: 'My Library', icon: Library, badgeKey: 'libraryCount' },
      { id: 'Saved Papers', label: 'Saved Papers', icon: Bookmark, badgeKey: 'savedCount' },
    ],
  },
  {
    group: 'AI INTELLIGENCE',
    items: [
      { id: 'AI Paper Analysis', label: 'AI Paper Analysis', icon: FileText },
      { id: 'Research Assistant', label: 'Research Assistant', icon: MessageSquare },
      { id: 'Research Gap Finder', label: 'Research Gap Finder', icon: Target },
      { id: 'Reproducibility Checker', label: 'Reproducibility Checker', icon: CheckCircle2 },
      { id: 'Compare Papers', label: 'Compare Papers', icon: GitCompareArrows },
    ],
  },
  {
    group: 'RESEARCH EXPLORATION',
    items: [
      { id: 'Knowledge Graph', label: 'Knowledge Graph', icon: Network },
      { id: 'Citation Network', label: 'Citation Network', icon: Share2 },
      { id: 'Literature Review', label: 'Literature Review', icon: BookOpenCheck },
      { id: 'Research Timeline', label: 'Research Timeline', icon: Clock3 },
    ],
  },
  {
    group: 'PERSONAL',
    items: [
      { id: 'Research Notes', label: 'Research Notes', icon: StickyNote, badgeKey: 'notesCount' },
      { id: 'Settings', label: 'Settings', icon: Settings },
    ],
  },
]

function getUserInitials(user) {
  if (!user) return 'G'
  const source = user.full_name || user.email || 'U'
  return source
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('')
}

export default function Sidebar({
  currentPage,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  counts = {},
  authUser = null,
  onOpenAuth,
  onLogout,
}) {
  return (
    <>
      {mobileOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={onCloseMobile}
        />
      )}

      <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <BrainCircuit size={22} />
          </div>
          <div>
            <b>Research<span>Lens</span></b>
            <small>INTELLIGENCE WORKSPACE</small>
          </div>
          <button
            className="icon-btn mobile-close"
            onClick={onCloseMobile}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <div className="workspace-switch">
          <div className="avatar">RL</div>
          <div>
            <b>Research Workspace</b>
            <small>{authUser ? 'Supabase Synced' : 'Guest Session'}</small>
          </div>
          <ChevronRight size={15} />
        </div>

        <nav className="sidebar-nav">
          {NAVIGATION_STRUCTURE.map(section => (
            <div className="nav-group" key={section.group}>
              <div className="nav-label">{section.group}</div>
              {section.items.map(item => {
                const Icon = item.icon
                const isActive = currentPage === item.id
                const count = item.badgeKey ? counts[item.badgeKey] : null

                return (
                  <button
                    key={item.id}
                    className={`nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      onNavigate(item.id)
                      if (onCloseMobile) onCloseMobile()
                    }}
                  >
                    <Icon size={16} />
                    <span>{item.label}</span>
                    {typeof count === 'number' && count > 0 && <em>{count}</em>}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="upgrade-card">
            <div className="spark">
              <Sparkles size={16} />
            </div>
            <b>{authUser ? 'Cloud Library Active' : 'Sign In for Sync'}</b>
            <p>
              {authUser
                ? 'Papers, Gemini analyses, collections, and notes are persisted to Supabase.'
                : 'Sign in with your Supabase account to persist papers, analyses, and notes.'}
            </p>
            {authUser ? (
              <button onClick={() => onNavigate('Upload Papers')}>
                Upload & Analyze <ChevronRight size={14} />
              </button>
            ) : (
              <button onClick={() => onOpenAuth?.('login')}>
                Sign In / Register <LogIn size={14} />
              </button>
            )}
          </div>

          <div className="profile">
            <div className="avatar profile-avatar">{getUserInitials(authUser)}</div>
            <div style={{ minWidth: 0 }}>
              <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {authUser ? (authUser.full_name || authUser.email) : 'Guest User'}
              </b>
              <small style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {authUser ? authUser.email : 'Not signed in'}
              </small>
            </div>
            {authUser ? (
              <button
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                onClick={onLogout}
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut size={15} />
              </button>
            ) : (
              <button
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                onClick={() => onOpenAuth?.('login')}
                title="Sign In"
                aria-label="Sign In"
              >
                <LogIn size={15} />
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  )
}
