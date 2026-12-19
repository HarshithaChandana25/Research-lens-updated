import React, { useState, useEffect, useMemo } from 'react'
import {
  Library,
  Bookmark,
  FolderPlus,
  Download,
  Trash2,
  FileText,
  BookOpen,
  Sparkles,
  Search,
  LoaderCircle,
  Pencil,
  Check,
  X,
  CheckCircle2,
} from 'lucide-react'
import CitationModal from '../components/CitationModal'
import { fetchCollectionPapers } from '../services/researchService'
import { useDebouncedValue } from '../utils/useDebouncedValue'

const LIBRARY_PAGE_SIZE = 12

export default function MyLibrary({
  authUser = null,
  userPapers = [],
  analysisHistory = [],
  collections = [],
  onDeletePaper,
  onCreateCollection,
  onUpdateCollection,
  onDeleteCollection,
  onAddPaperToCollection,
  onRemovePaperFromCollection,
  onExportCsv,
  onOpenPaper,
  onOpenAuth,
  onToast,
  onNavigate,
}) {
  const [activeCollectionId, setActiveCollectionId] = useState('all')
  const [collectionPapers, setCollectionPapers] = useState([])
  const [loadingCollection, setLoadingCollection] = useState(false)
  const [newCollectionName, setNewCollectionName] = useState('')
  const [newCollectionDesc, setNewCollectionDesc] = useState('')
  const [isCreatingCollection, setIsCreatingCollection] = useState(false)
  const [editingCollectionId, setEditingCollectionId] = useState(null)
  const [editCollectionName, setEditCollectionName] = useState('')
  const [selectedCitationPaper, setSelectedCitationPaper] = useState(null)
  const [searchFilter, setSearchFilter] = useState('')
  const debouncedSearch = useDebouncedValue(searchFilter, 160)
  const [yearFilter, setYearFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [sortBy, setSortBy] = useState('recent')
  const [pageNum, setPageNum] = useState(1)
  const [error, setError] = useState('')

  useEffect(() => {
    setPageNum(1)
  }, [debouncedSearch, yearFilter, statusFilter, sortBy, activeCollectionId])

  useEffect(() => {
    if (!authUser || activeCollectionId === 'all') {
      setCollectionPapers([])
      return
    }
    let mounted = true
    setLoadingCollection(true)
    setError('')
    fetchCollectionPapers(activeCollectionId)
      .then((res) => {
        if (!mounted) return
        const papers = (res?.papers || [])
          .map(entry => entry.papers)
          .filter(Boolean)
        setCollectionPapers(papers)
      })
      .catch((err) => {
        if (mounted) setError(err instanceof Error ? err.message : 'Unable to load collection papers.')
      })
      .finally(() => {
        if (mounted) setLoadingCollection(false)
      })
    return () => { mounted = false }
  }, [activeCollectionId, authUser])

  const analyzedPaperIds = useMemo(
    () => new Set(analysisHistory.map(a => a.paper_id).filter(Boolean)),
    [analysisHistory],
  )

  const sourcePapers = activeCollectionId === 'all' ? userPapers : collectionPapers

  const availableYears = useMemo(() => {
    const years = Array.from(new Set(
      sourcePapers.map(p => p.publication_year).filter(y => typeof y === 'number'),
    )).sort((a, b) => b - a)
    return ['All', ...years]
  }, [sourcePapers])

  const displayedPapers = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase()
    const filtered = sourcePapers.filter(p => {
      if (yearFilter !== 'All' && String(p.publication_year) !== String(yearFilter)) return false
      const isAnalyzed = analyzedPaperIds.has(p.id)
      if (statusFilter === 'Analyzed' && !isAnalyzed) return false
      if (statusFilter === 'Pending' && isAnalyzed) return false
      if (!q) return true
      const authorsText = Array.isArray(p.authors) ? p.authors.join(' ') : (p.authors || '')
      return `${p.title} ${authorsText} ${p.journal || ''} ${p.doi || ''}`.toLowerCase().includes(q)
    })

    const sorted = [...filtered]
    if (sortBy === 'title') {
      sorted.sort((a, b) => (a.title || '').localeCompare(b.title || ''))
    } else if (sortBy === 'year_desc') {
      sorted.sort((a, b) => (b.publication_year || 0) - (a.publication_year || 0))
    } else if (sortBy === 'year_asc') {
      sorted.sort((a, b) => (a.publication_year || 9999) - (b.publication_year || 9999))
    } else {
      sorted.sort((a, b) => String(b.saved_at || b.created_at || '').localeCompare(String(a.saved_at || a.created_at || '')))
    }
    return sorted
  }, [sourcePapers, debouncedSearch, yearFilter, statusFilter, sortBy, analyzedPaperIds])

  const totalPages = Math.max(1, Math.ceil(displayedPapers.length / LIBRARY_PAGE_SIZE))
  const safePage = Math.min(pageNum, totalPages)
  const paginatedPapers = useMemo(
    () => displayedPapers.slice((safePage - 1) * LIBRARY_PAGE_SIZE, safePage * LIBRARY_PAGE_SIZE),
    [displayedPapers, safePage],
  )

  const activeCollection = collections.find(c => c.id === activeCollectionId) || null

  const handleCreateCollectionSubmit = async (e) => {
    e.preventDefault()
    if (!newCollectionName.trim()) return
    setError('')
    try {
      await onCreateCollection?.(newCollectionName.trim(), newCollectionDesc.trim())
      setNewCollectionName('')
      setNewCollectionDesc('')
      setIsCreatingCollection(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create collection.')
    }
  }

  const handleSaveRenameCollection = async (collectionId) => {
    if (!editCollectionName.trim()) return
    setError('')
    try {
      await onUpdateCollection?.(collectionId, { collectionName: editCollectionName.trim() })
      setEditingCollectionId(null)
      setEditCollectionName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename collection.')
    }
  }

  const handleDeleteActiveCollection = async (collectionId) => {
    setError('')
    try {
      await onDeleteCollection?.(collectionId)
      if (activeCollectionId === collectionId) setActiveCollectionId('all')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete collection.')
    }
  }

  const handleAssignCollection = async (paperId, collectionId) => {
    if (!collectionId) return
    setError('')
    try {
      await onAddPaperToCollection?.(collectionId, paperId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add paper to collection.')
    }
  }

  const handleRemoveFromActiveCollection = async (paperId) => {
    setError('')
    const previous = collectionPapers
    setCollectionPapers(prev => prev.filter(p => p.id !== paperId))
    try {
      await onRemovePaperFromCollection?.(activeCollectionId, paperId)
    } catch (err) {
      setCollectionPapers(previous)
      setError(err instanceof Error ? err.message : 'Failed to remove paper from collection.')
    }
  }

  return (
    <div className="library-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><Library size={14} /> SUPABASE RESEARCH LIBRARY</div>
          <h2>My Research Library</h2>
          <p>
            Search, filter, sort, organize into Supabase collections, inspect Gemini analyses,
            and export your personal library as CSV.
          </p>
        </div>

        <div className="library-actions">
          <button
            className="btn secondary"
            disabled={!authUser || userPapers.length === 0}
            onClick={() => onExportCsv?.().catch(e => setError(e.message))}
          >
            <Download size={15} /> Export CSV
          </button>
          <button
            className="btn primary"
            onClick={() => {
              if (!authUser) {
                onOpenAuth?.('login')
                return
              }
              setIsCreatingCollection(true)
            }}
          >
            <FolderPlus size={15} /> New Collection
          </button>
        </div>
      </div>

      {!authUser ? (
        <div className="empty-panel">
          <Bookmark size={36} />
          <h3>Sign In to Access Your Supabase Library</h3>
          <p>Your personal papers and collections are protected per user account.</p>
          <button className="btn primary" onClick={onOpenAuth}>Sign In / Register</button>
        </div>
      ) : (
        <>
          {error && (
            <div className="status-banner error" role="alert" style={{ marginBottom: 14 }}>
              <span>{error}</span>
            </div>
          )}

          <div className="collections-bar">
            <button
              className={`collection-tab ${activeCollectionId === 'all' ? 'active' : ''}`}
              onClick={() => setActiveCollectionId('all')}
            >
              All Papers ({userPapers.length})
            </button>
            {collections.map(col => (
              <div key={col.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                {editingCollectionId === col.id ? (
                  <div className="collection-tab active" style={{ gap: 6 }}>
                    <input
                      value={editCollectionName}
                      onChange={(e) => setEditCollectionName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveRenameCollection(col.id)
                        if (e.key === 'Escape') setEditingCollectionId(null)
                      }}
                      style={{ width: 130, padding: '2px 6px', fontSize: 12 }}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="icon-btn small"
                      onClick={() => handleSaveRenameCollection(col.id)}
                      title="Save collection name"
                    >
                      <Check size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn small"
                      onClick={() => setEditingCollectionId(null)}
                      title="Cancel"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ) : (
                  <button
                    className={`collection-tab ${activeCollectionId === col.id ? 'active' : ''}`}
                    onClick={() => setActiveCollectionId(col.id)}
                  >
                    <span className="col-dot" style={{ background: '#8b5cf6' }} />
                    {col.collection_name}
                  </button>
                )}
              </div>
            ))}
          </div>

          {activeCollection && editingCollectionId !== activeCollection.id && (
            <div className="notice-box" style={{ marginBottom: 14, justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <b>{activeCollection.collection_name}</b>
                {activeCollection.description ? ` — ${activeCollection.description}` : ''}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn secondary small-btn"
                  onClick={() => {
                    setEditingCollectionId(activeCollection.id)
                    setEditCollectionName(activeCollection.collection_name)
                  }}
                >
                  <Pencil size={13} /> Rename
                </button>
                <button
                  type="button"
                  className="btn secondary small-btn"
                  onClick={() => handleDeleteActiveCollection(activeCollection.id)}
                >
                  <Trash2 size={13} /> Delete Collection
                </button>
              </div>
            </div>
          )}

          {isCreatingCollection && (
            <form className="new-collection-card" onSubmit={handleCreateCollectionSubmit}>
              <div className="collection-input-row">
                <input
                  placeholder="Collection name..."
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                  required
                  autoFocus
                />
                <input
                  placeholder="Description (optional)..."
                  value={newCollectionDesc}
                  onChange={(e) => setNewCollectionDesc(e.target.value)}
                />
                <button type="submit" className="btn primary small-btn">Create</button>
                <button
                  type="button"
                  className="btn secondary small-btn"
                  onClick={() => setIsCreatingCollection(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="library-search-strip" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div className="search-field-mini">
              <Search size={15} />
              <input
                placeholder="Search title, authors, venue, DOI..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <select
                className="filter-select"
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                aria-label="Filter by year"
              >
                {availableYears.map(y => (
                  <option key={y} value={y}>{y === 'All' ? 'All Years' : y}</option>
                ))}
              </select>

              <select
                className="filter-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by analysis status"
              >
                <option value="All">All Statuses</option>
                <option value="Analyzed">Analyzed Only</option>
                <option value="Pending">Not Analyzed</option>
              </select>

              <select
                className="filter-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort papers"
              >
                <option value="recent">Recently Saved</option>
                <option value="year_desc">Year (Newest)</option>
                <option value="year_asc">Year (Oldest)</option>
                <option value="title">Title (A–Z)</option>
              </select>

              <span className="library-count-text">
                {loadingCollection ? 'Loading collection...' : `${displayedPapers.length} paper(s)`}
              </span>
            </div>
          </div>

          {loadingCollection ? (
            <div className="empty-panel">
              <LoaderCircle size={28} className="spin" />
              <h3>Loading Collection Papers...</h3>
            </div>
          ) : displayedPapers.length === 0 ? (
            <div className="empty-panel">
              <Bookmark size={36} />
              <h3>No Papers Found</h3>
              <p>
                {activeCollectionId === 'all'
                  ? 'Upload a PDF or save a paper from Discover Papers to populate your library.'
                  : 'This collection has no matching papers yet. Add papers from the All Papers view.'}
              </p>
              <button className="btn primary" onClick={() => onNavigate('Upload Papers')}>
                Upload a Paper
              </button>
            </div>
          ) : (
            <>
              <div className="library-items-list">
              {paginatedPapers.map(paper => {
                const authorsStr = Array.isArray(paper.authors)
                  ? paper.authors.join(', ')
                  : (paper.authors || 'Authors unavailable')
                const hasAnalysis = analyzedPaperIds.has(paper.id)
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
                        {hasAnalysis && (
                          <>
                            <span>•</span>
                            <span style={{ color: '#34d399', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <CheckCircle2 size={12} /> Analyzed
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="paper-row-actions">
                      {activeCollectionId === 'all' && collections.length > 0 && (
                        <select
                          className="filter-select"
                          defaultValue=""
                          aria-label={`Add ${paper.title} to collection`}
                          onChange={(e) => {
                            if (e.target.value) {
                              handleAssignCollection(paper.id, e.target.value)
                              e.target.value = ''
                            }
                          }}
                        >
                          <option value="">+ Add to collection</option>
                          {collections.map(c => (
                            <option key={c.id} value={c.id}>{c.collection_name}</option>
                          ))}
                        </select>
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
                      {activeCollectionId !== 'all' ? (
                        <button
                          className="icon-btn delete-btn"
                          onClick={() => handleRemoveFromActiveCollection(paper.id)}
                          title="Remove from collection"
                        >
                          <Trash2 size={16} />
                        </button>
                      ) : (
                        <button
                          className="icon-btn delete-btn"
                          onClick={() => onDeletePaper?.(paper.id).catch(e => setError(e.message))}
                          title="Delete paper"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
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
            {totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, marginTop: 16 }}>
                <button className="btn secondary small-btn" disabled={safePage <= 1} onClick={() => setPageNum(p => Math.max(1, p - 1))}>
                  Previous
                </button>
                <span style={{ fontSize: 13, color: '#cbd5e1' }}>Page {safePage} of {totalPages}</span>
                <button className="btn secondary small-btn" disabled={safePage >= totalPages} onClick={() => setPageNum(p => Math.min(totalPages, p + 1))}>
                  Next
                </button>
              </div>
            )}
            </>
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
