import React, { useState, useMemo } from 'react'
import {
  Bookmark,
  BookmarkMinus,
  FileText,
  BookOpen,
  Sparkles,
  Download,
  Search,
  ExternalLink,
} from 'lucide-react'
import CitationModal from '../components/CitationModal'
import { useDebouncedValue } from '../utils/useDebouncedValue'

export default function SavedPapers({
  authUser = null,
  userPapers = [],
  analysisHistory = [],
  onUnbookmarkPaper,
  onExportCsv,
  onOpenPaper,
  onOpenAuth,
  onToast,
  onNavigate,
}) {
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search, 160)
  const [sortBy, setSortBy] = useState('recent')
  const [selectedCitationPaper, setSelectedCitationPaper] = useState(null)
  const [error, setError] = useState('')

  const analyzedIds = useMemo(
    () => new Set(analysisHistory.map(a => a.paper_id).filter(Boolean)),
    [analysisHistory],
  )

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase()
    const list = userPapers.filter(p => {
      if (!q) return true
      const authorsStr = Array.isArray(p.authors) ? p.authors.join(' ') : (p.authors || '')
      return `${p.title} ${authorsStr} ${p.journal || ''} ${p.doi || ''}`.toLowerCase().includes(q)
    })

    const sorted = [...list]
    if (sortBy === 'title') sorted.sort((a, b) => (a.title || '').localeCompare(b.title || ''))
    else if (sortBy === 'year') sorted.sort((a, b) => (b.publication_year || 0) - (a.publication_year || 0))
    else sorted.sort((a, b) => String(b.saved_at || b.created_at || '').localeCompare(String(a.saved_at || a.created_at || '')))
    return sorted
  }, [userPapers, debouncedSearch, sortBy])

  return (
    <div className="saved-papers-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><Bookmark size={14} /> SAVED SUPABASE LITERATURE</div>
          <h2>Saved Papers &amp; Bookmarks</h2>
          <p>
            Papers bookmarked to your Supabase account via <code>saved_papers</code>.
            Consistent with My Library across refreshes and sessions.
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

          <div className="library-search-strip" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div className="search-field-mini">
              <Search size={15} />
              <input
                placeholder="Search saved papers..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <select
                className="filter-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort saved papers"
              >
                <option value="recent">Recently Bookmarked</option>
                <option value="year">Publication Year</option>
                <option value="title">Title (A–Z)</option>
              </select>
              <span className="library-count-text">{filtered.length} saved paper(s)</span>
            </div>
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
                const hasAnalysis = analyzedIds.has(paper.id)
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
                        {paper.doi && <><span>•</span>DOI: {paper.doi}</>}
                      </div>
                    </div>

                    <div className="paper-row-actions">
                      {paper.paper_url && (
                        <a
                          href={paper.paper_url}
                          target="_blank"
                          rel="noreferrer"
                          className="icon-btn"
                          title="Open external paper link"
                        >
                          <ExternalLink size={15} />
                        </a>
                      )}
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
                        onClick={() => onUnbookmarkPaper?.(paper.id).catch(e => setError(e.message))}
                        title="Remove bookmark"
                      >
                        <BookmarkMinus size={16} />
                      </button>
                      <button
                        className="btn secondary small-btn"
                        onClick={() => onOpenPaper(paper)}
                      >
                        <Sparkles size={13} /> {hasAnalysis ? 'View Analysis' : 'Open'}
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
