import React, { useState } from 'react'
import {
  Bookmark,
  FileText,
  BookOpen,
  Sparkles,
  Trash2,
  Download,
  Search,
} from 'lucide-react'
import CitationModal from '../components/CitationModal'

export default function SavedPapers({
  authUser = null,
  userPapers = [],
  onDeletePaper,
  onExportCsv,
  onOpenPaper,
  onOpenAuth,
  onToast,
  onNavigate,
}) {
  const [search, setSearch] = useState('')
  const [selectedCitationPaper, setSelectedCitationPaper] = useState(null)
  const [error, setError] = useState('')

  const filtered = userPapers.filter(p => {
    if (!search.trim()) return true
    const authorsStr = Array.isArray(p.authors) ? p.authors.join(' ') : (p.authors || '')
    return `${p.title} ${authorsStr} ${p.journal || ''}`.toLowerCase().includes(search.toLowerCase())
  })

  return (
    <div className="saved-papers-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><Bookmark size={14} /> SAVED SUPABASE LITERATURE</div>
          <h2>Saved Papers</h2>
          <p>
            Papers saved to your Supabase account via <code>saved_papers</code>.
          </p>
        </div>

        <button
          className="btn secondary"
          disabled={!authUser || userPapers.length === 0}
          onClick={() => onExportCsv?.().catch(e => setError(e.message))}
        >
          <Download size={15} /> Export CSV
        </button>
      </div>

      {!authUser ? (
        <div className="empty-panel">
          <Bookmark size={36} />
          <h3>Sign In to View Saved Papers</h3>
          <p>Saved papers are stored per authenticated Supabase user.</p>
          <button className="btn primary" onClick={onOpenAuth}>Sign In / Register</button>
        </div>
      ) : (
        <>
          {error && (
            <div className="status-banner error" role="alert" style={{ marginBottom: 14 }}>
              <span>{error}</span>
            </div>
          )}

          <div className="library-search-strip">
            <div className="search-field-mini">
              <Search size={15} />
              <input
                placeholder="Search saved papers..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <span className="library-count-text">{filtered.length} saved paper(s)</span>
          </div>

          {filtered.length === 0 ? (
            <div className="empty-panel">
              <Bookmark size={36} />
              <h3>No Saved Papers Found</h3>
              <p>Upload a PDF or bookmark papers from Discover Papers to save them here.</p>
              <button className="btn primary" onClick={() => onNavigate('Discover Papers')}>
                Discover Papers
              </button>
            </div>
          ) : (
            <div className="library-items-list">
              {filtered.map(paper => {
                const authorsStr = Array.isArray(paper.authors)
                  ? paper.authors.join(', ')
                  : (paper.authors || 'Authors unavailable')
                return (
                  <div className="library-paper-row" key={paper.id}>
                    <div className="paper-symbol">
                      <FileText size={18} />
                    </div>

                    <div className="paper-info">
                      <button className="paper-name" onClick={() => onOpenPaper(paper)}>
                        {paper.title}
                      </button>
                      <div className="paper-meta">
                        {authorsStr}
                        {paper.publication_year && <><span>•</span>{paper.publication_year}</>}
                        {paper.journal && <><span>•</span>{paper.journal}</>}
                      </div>
                    </div>

                    <div className="paper-row-actions">
                      <button
                        className="icon-btn cite-btn"
                        onClick={() => setSelectedCitationPaper({
                          ...paper,
                          authors: authorsStr,
                          year: paper.publication_year || '',
                          venue: paper.journal || '',
                        })}
                        title="Generate Citation"
                      >
                        <BookOpen size={16} />
                      </button>
                      <button
                        className="icon-btn delete-btn"
                        onClick={() => onDeletePaper?.(paper.id).catch(e => setError(e.message))}
                        title="Remove saved paper"
                      >
                        <Trash2 size={16} />
                      </button>
                      <button
                        className="btn secondary small-btn"
                        onClick={() => onOpenPaper(paper)}
                      >
                        <Sparkles size={13} /> Open
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {selectedCitationPaper && (
        <CitationModal
          paper={selectedCitationPaper}
          onClose={() => setSelectedCitationPaper(null)}
          onToast={onToast}
        />
      )}
    </div>
  )
}
