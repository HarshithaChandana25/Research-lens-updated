import React, { useState, useMemo, useEffect } from 'react'
import {
  Compass,
  Search,
  Bookmark,
  BookOpen,
  ArrowUpRight,
  Sparkles,
  Globe,
  LoaderCircle,
} from 'lucide-react'
import CitationModal from '../components/CitationModal'
import { searchSemanticScholar } from '../services/semanticScholar'

export default function DiscoverPapers({
  samplePapers = [],
  databasePapers = [],
  userPapers = [],
  authUser = null,
  initialQuery = '',
  onSavePaper,
  onOpenPaper,
  onToast,
}) {
  const [query, setQuery] = useState(initialQuery)
  const [selectedTopic, setSelectedTopic] = useState('All')
  const [selectedVenue, setSelectedVenue] = useState('All')
  const [sortBy, setSortBy] = useState('citations')
  const [selectedPaperForCitation, setSelectedPaperForCitation] = useState(null)
  const [liveResults, setLiveResults] = useState(null)
  const [semanticLoading, setSemanticLoading] = useState(false)
  const [savingId, setSavingId] = useState(null)

  useEffect(() => {
    if (initialQuery) setQuery(initialQuery)
  }, [initialQuery])

  const databaseCorpus = databasePapers.map(p => ({
    ...p,
    authors: Array.isArray(p.authors) ? p.authors.join(', ') : (p.authors || ''),
    year: p.publication_year || p.year || 0,
    venue: p.journal || p.venue || 'Unknown venue',
    topic: p.topic || 'Database',
    citations: p.citations || 0,
    isDatabase: true,
  }))

  const activeList = liveResults || [
    ...databaseCorpus,
    ...samplePapers.map(p => ({ ...p, isSample: true })),
  ]

  const topics = useMemo(() => ['All', ...new Set(activeList.map(p => p.topic).filter(Boolean))], [activeList])
  const venues = useMemo(() => ['All', ...new Set(activeList.map(p => p.venue).filter(Boolean))], [activeList])

  const filteredPapers = useMemo(() => {
    const result = activeList.filter(p => {
      const matchQuery = !query.trim() || (
        `${p.title} ${p.authors} ${p.topic || ''} ${(p.tags || []).join(' ')} ${p.abstract || ''}`
      ).toLowerCase().includes(query.toLowerCase())
      const matchTopic = selectedTopic === 'All' || p.topic === selectedTopic
      const matchVenue = selectedVenue === 'All' || p.venue === selectedVenue
      return matchQuery && matchTopic && matchVenue
    })

    if (sortBy === 'citations') result.sort((a, b) => (b.citations || 0) - (a.citations || 0))
    else if (sortBy === 'year') result.sort((a, b) => (b.year || 0) - (a.year || 0))
    else if (sortBy === 'title') result.sort((a, b) => a.title.localeCompare(b.title))
    return result
  }, [activeList, query, selectedTopic, selectedVenue, sortBy])

  const handleSemanticSearch = async () => {
    if (!query.trim() || semanticLoading) return
    setSemanticLoading(true)
    const results = await searchSemanticScholar(query, 10)
    setSemanticLoading(false)
    if (results && results.length > 0) {
      setLiveResults(results)
      setSelectedTopic('All')
      setSelectedVenue('All')
      onToast?.(`Retrieved ${results.length} live papers from Semantic Scholar.`)
    } else {
      setLiveResults(null)
      onToast?.('Semantic Scholar returned no results or is unavailable; showing Sample Reference Corpus.')
    }
  }

  const handleSaveToLibrary = async (paper) => {
    setSavingId(paper.id)
    try {
      const authors = Array.isArray(paper.authors)
        ? paper.authors
        : String(paper.authors || '').split(',').map(s => s.trim()).filter(Boolean)
      const created = await onSavePaper?.({
        title: paper.title,
        abstract: paper.abstract || null,
        authors,
        doi: paper.doi || null,
        publication_year: typeof paper.year === 'number' ? paper.year : null,
        journal: paper.venue || null,
      })
      if (created) onToast?.(`Saved "${created.title}" to Supabase library.`)
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Unable to save paper.')
    } finally {
      setSavingId(null)
    }
  }

  return (
    <div className="discover-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><Compass size={14} /> CORPUS EXPLORATION & DISCOVERY</div>
          <h2>Discover Research Papers</h2>
          <p>
            Browse Supabase research papers and the built-in Sample Reference Corpus, or search Semantic Scholar,
            and save papers directly into your Supabase library.
          </p>
        </div>

        <button
          className="btn secondary"
          onClick={() => {
            setQuery('')
            setLiveResults(null)
            setSelectedTopic('All')
            setSelectedVenue('All')
            setSortBy('citations')
          }}
        >
          Reset View
        </button>
      </div>

      <div className="discover-filter-card">
        <div className="search-field">
          <Search size={16} />
          <input
            placeholder="Search Semantic Scholar or filter corpus (e.g. Transformers, RAG, LoRA)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSemanticSearch()
            }}
          />
          {query && <button className="clear-btn" onClick={() => setQuery('')}>×</button>}
        </div>

        <div className="filter-selects-row">
          <div className="select-wrap">
            <label>Topic:</label>
            <select value={selectedTopic} onChange={(e) => setSelectedTopic(e.target.value)}>
              {topics.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>

          <div className="select-wrap">
            <label>Venue:</label>
            <select value={selectedVenue} onChange={(e) => setSelectedVenue(e.target.value)}>
              {venues.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>

          <div className="select-wrap">
            <label>Sort By:</label>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="citations">Most Cited</option>
              <option value="year">Latest Publication</option>
              <option value="title">Title (A-Z)</option>
            </select>
          </div>

          <button
            className="btn secondary semantic-btn"
            onClick={handleSemanticSearch}
            disabled={semanticLoading || !query.trim()}
          >
            {semanticLoading ? <LoaderCircle size={14} className="spin" /> : <Globe size={14} />}
            Semantic Search
          </button>
        </div>
      </div>

      <div className="discover-results-header">
        <span>
          Showing <b>{filteredPapers.length}</b> paper(s){' '}
          <span className="sample-tag" style={{ marginLeft: 8 }}>
            {liveResults ? 'LIVE SEMANTIC SCHOLAR RESULTS' : 'SUPABASE + SAMPLE REFERENCE CORPUS'}
          </span>
        </span>
      </div>

      {filteredPapers.length === 0 ? (
        <div className="empty-panel">
          <Search size={32} />
          <h3>No Papers Found</h3>
          <p>No publications matched your search query and active filters.</p>
          <button
            className="btn primary"
            onClick={() => {
              setQuery('')
              setLiveResults(null)
              setSelectedTopic('All')
              setSelectedVenue('All')
            }}
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="paper-card-list">
          {filteredPapers.map(paper => {
            const alreadySaved = authUser && userPapers.some(
              up => up.title?.toLowerCase() === paper.title?.toLowerCase(),
            )
            return (
              <div className="paper-discover-card" key={paper.id}>
                <div className="card-top-row">
                  <div className="card-badge-group">
                    {paper.isDatabase && <span className="status-pill green">Supabase</span>}
                    {paper.isSample && <span className="sample-tag">SAMPLE</span>}
                    {paper.isLiveApiResult && <span className="status-pill green">Semantic Scholar</span>}
                    <span className="topic-badge">{paper.topic}</span>
                    <span className="venue-badge">{paper.venue} {paper.year}</span>
                  </div>

                  <div className="card-top-actions">
                    <button
                      className="icon-btn cite-btn"
                      onClick={() => setSelectedPaperForCitation(paper)}
                      title="Cite Paper"
                    >
                      <BookOpen size={16} />
                    </button>
                    <button
                      className={`icon-btn save-btn ${alreadySaved ? 'saved' : ''}`}
                      disabled={savingId === paper.id || alreadySaved}
                      onClick={() => handleSaveToLibrary(paper)}
                      title={alreadySaved ? 'Saved in Supabase library' : 'Save to Supabase library'}
                    >
                      {savingId === paper.id
                        ? <LoaderCircle size={15} className="spin" />
                        : <Bookmark size={16} fill={alreadySaved ? 'currentColor' : 'none'} />}
                    </button>
                  </div>
                </div>

                <h3 className="card-paper-title" onClick={() => onOpenPaper(paper)}>
                  {paper.title}
                </h3>
                <p className="card-authors">{paper.authors}</p>
                <p className="card-abstract">{paper.abstract}</p>

                <div className="card-bottom-bar">
                  <div className="citation-count-box">
                    <b>{paper.citations?.toLocaleString() || '—'}</b>
                    <small>Citations</small>
                  </div>

                  <div className="card-cta-group">
                    <button
                      className="btn secondary small-btn"
                      disabled={savingId === paper.id || alreadySaved}
                      onClick={() => handleSaveToLibrary(paper)}
                    >
                      <Bookmark size={14} /> {alreadySaved ? 'In Library' : 'Save to Library'}
                    </button>
                    <button
                      className="btn primary small-btn"
                      onClick={() => onOpenPaper(paper)}
                    >
                      <Sparkles size={14} /> View Details <ArrowUpRight size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {selectedPaperForCitation && (
        <CitationModal
          paper={selectedPaperForCitation}
          onClose={() => setSelectedPaperForCitation(null)}
          onToast={onToast}
        />
      )}
    </div>
  )
}
