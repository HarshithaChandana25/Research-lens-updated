import React, { useState, useEffect } from 'react'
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
  Plus,
} from 'lucide-react'
import CitationModal from '../components/CitationModal'
import { fetchCollectionPapers } from '../services/researchService'

export default function MyLibrary({
  authUser = null,
  userPapers = [],
  collections = [],
  onDeletePaper,
  onCreateCollection,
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
  const [selectedCitationPaper, setSelectedCitationPaper] = useState(null)
  const [searchFilter, setSearchFilter] = useState('')
  const [error, setError] = useState('')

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

  const sourcePapers = activeCollectionId === 'all' ? userPapers : collectionPapers
  const displayedPapers = sourcePapers.filter(p => {
    if (!searchFilter.trim()) return true
    const authorsText = Array.isArray(p.authors) ? p.authors.join(' ') : (p.authors || '')
    return `${p.title} ${authorsText} ${p.journal || ''}`.toLowerCase().includes(searchFilter.toLowerCase())
  })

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
    try {
      await onRemovePaperFromCollection?.(activeCollectionId, paperId)
      setCollectionPapers(prev => prev.filter(p => p.id !== paperId))
    } catch (err) {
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
            Organize your saved papers in Supabase collections, generate citations,
            and export your personal library directly as CSV from FastAPI.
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
              <button
                key={col.id}
                className={`collection-tab ${activeCollectionId === col.id ? 'active' : ''}`}
                onClick={() => setActiveCollectionId(col.id)}
              >
                <span className="col-dot" style={{ background: '#8b5cf6' }} />
                {col.collection_name}
              </button>
            ))}
          </div>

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

          <div className="library-search-strip">
            <div className="search-field-mini">
              <Search size={15} />
              <input
                placeholder="Filter papers in view..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
              />
            </div>
            <span className="library-count-text">
              {loadingCollection ? 'Loading collection...' : `${displayedPapers.length} paper(s)`}
            </span>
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
                  : 'This collection has no papers yet. Add papers from the All Papers view.'}
              </p>
              <button className="btn primary" onClick={() => onNavigate('Upload Papers')}>
                Upload a Paper
              </button>
            </div>
          ) : (
            <div className="library-items-list">
              {displayedPapers.map(paper => {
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
