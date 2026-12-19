import React, { useState, useMemo, useEffect, useRef } from 'react'
import {
  Compass,
  Search,
  Bookmark,
  BookOpen,
  ArrowUpRight,
  Sparkles,
  Globe,
  LoaderCircle,
  ExternalLink,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import CitationModal from '../components/CitationModal'
import { searchAcademicPapers } from '../services/researchService'
import { useDebouncedValue } from '../utils/useDebouncedValue'

const PAGE_SIZE = 8

export default function DiscoverPapers({
  samplePapers = [],
  databasePapers = [],
  userPapers = [],
  authUser = null,
  initialQuery = '',
  onSavePaper,
  onBookmarkPaper,
  onOpenPaper,
  onToast,
}) {
  const [corpusMode, setCorpusMode] = useState('real') // 'real' | 'sample'
  const [query, setQuery] = useState(initialQuery)
  const debouncedQuery = useDebouncedValue(query, 180)
  const [authorFilter, setAuthorFilter] = useState('')
  const debouncedAuthor = useDebouncedValue(authorFilter, 180)
  const [yearFrom, setYearFrom] = useState('')
  const [yearTo, setYearTo] = useState('')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [selectedTopic, setSelectedTopic] = useState('All')
  const [selectedVenue, setSelectedVenue] = useState('All')
  const [sortBy, setSortBy] = useState('citations')
  const [currentPageNum, setCurrentPageNum] = useState(1)
  const [selectedPaperForCitation, setSelectedPaperForCitation] = useState(null)
  const [liveResults, setLiveResults] = useState(null)
  const [searchMeta, setSearchMeta] = useState({ sourcesUsed: [], warnings: [], cached: false })
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [savingId, setSavingId] = useState(null)
  const searchAbortRef = useRef(null)

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery)
      setCorpusMode('real')
    }
  }, [initialQuery])

  useEffect(() => {
    setCurrentPageNum(1)
  }, [debouncedQuery, debouncedAuthor, yearFrom, yearTo, selectedTopic, selectedVenue, sortBy, corpusMode, liveResults])

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort()
    }
  }, [])

  const databaseCorpus = useMemo(() => databasePapers.map(p => ({
    ...p,
    authors: Array.isArray(p.authors) ? p.authors.join(', ') : (p.authors || ''),
    year: p.publication_year || p.year || 0,
    venue: p.journal || p.venue || 'Academic Publication',
    topic: p.topic || 'Supabase Catalogue',
    citations: p.citations || 0,
    isDatabase: true,
  })), [databasePapers])

  const activeList = useMemo(() => {
    if (corpusMode === 'sample') {
      return samplePapers.map(p => ({ ...p, isSample: true }))
    }
    if (liveResults) {
      return liveResults.map(p => ({
        ...p,
        authors: Array.isArray(p.authors) ? p.authors.join(', ') : (p.authors || ''),
        year: p.publication_year || p.year || 0,
        venue: p.journal || p.venue || 'Academic Publication',
      }))
    }
    return databaseCorpus
  }, [corpusMode, liveResults, databaseCorpus, samplePapers])

  const topics = useMemo(() => ['All', ...new Set(activeList.map(p => p.topic).filter(Boolean))], [activeList])
  const venues = useMemo(() => ['All', ...new Set(activeList.map(p => p.venue).filter(Boolean))], [activeList])

  const filteredPapers = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase()
    const aQ = debouncedAuthor.trim().toLowerCase()
    const yFrom = yearFrom ? Number(yearFrom) : null
    const yTo = yearTo ? Number(yearTo) : null

    const result = activeList.filter(p => {
      const matchQuery = (corpusMode === 'real' && liveResults) || !q || (
        `${p.title} ${p.authors} ${p.topic || ''} ${p.doi || ''} ${(p.tags || []).join(' ')} ${p.abstract || ''}`
      ).toLowerCase().includes(q)
      const matchAuthor = !aQ || String(p.authors || '').toLowerCase().includes(aQ)
      const matchYearFrom = !yFrom || (Number(p.year) >= yFrom)
      const matchYearTo = !yTo || (Number(p.year) <= yTo)
      const matchTopic = selectedTopic === 'All' || p.topic === selectedTopic
      const matchVenue = selectedVenue === 'All' || p.venue === selectedVenue
      return matchQuery && matchAuthor && matchYearFrom && matchYearTo && matchTopic && matchVenue
    })

    if (sortBy === 'citations') result.sort((a, b) => (b.citations || 0) - (a.citations || 0))
    else if (sortBy === 'year') result.sort((a, b) => (b.year || 0) - (a.year || 0))
    else if (sortBy === 'title') result.sort((a, b) => (a.title || '').localeCompare(b.title || ''))
    return result
  }, [activeList, corpusMode, liveResults, debouncedQuery, debouncedAuthor, yearFrom, yearTo, selectedTopic, selectedVenue, sortBy])

  const totalPages = Math.max(1, Math.ceil(filteredPapers.length / PAGE_SIZE))
  const safePage = Math.min(currentPageNum, totalPages)
  const paginatedPapers = useMemo(
    () => filteredPapers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredPapers, safePage],
  )

  const handleAcademicSearch = async () => {
    if (!query.trim()) return
    setCorpusMode('real')
    searchAbortRef.current?.abort()
    const controller = new AbortController()
    searchAbortRef.current = controller

    setSearchLoading(true)
    setSearchError('')
    try {
      const res = await searchAcademicPapers({
        query: query.trim(),
        limit: 20,
        source: sourceFilter,
        yearFrom: yearFrom ? Number(yearFrom) : null,
        yearTo: yearTo ? Number(yearTo) : null,
        author: authorFilter.trim() || null,
        signal: controller.signal,
      })
      const papers = res?.papers || []
      setLiveResults(papers)
      setSearchMeta({
        sourcesUsed: res?.sources_used || [],
        warnings: res?.warnings || [],
        cached: Boolean(res?.cached),
      })
      setSelectedTopic('All')
      setSelectedVenue('All')
      if (papers.length > 0) {
        onToast?.(`Found ${papers.length} real paper(s) via ${(res?.sources_used || ['Academic APIs']).join(' & ')}.`)
      } else {
        onToast?.('No external academic papers matched your query.')
      }
    } catch (err) {
      if (err?.status === 499) return
      const msg = err instanceof Error ? err.message : 'Academic search failed.'
      setSearchError(msg)
      setLiveResults(null)
    } finally {
      setSearchLoading(false)
    }
  }

  const handleSaveToLibrary = async (paper) => {
    if (paper.isSample) {
      onToast?.('Sample reference papers are for demonstration only and cannot be saved as real library records.')
      return
    }
    setSavingId(paper.id)
    try {
      if (paper.isDatabase && paper.id && onBookmarkPaper) {
        await onBookmarkPaper(paper.id)
        onToast?.(`Bookmarked "${paper.title}" in your library.`)
        return
      }
      const authors = Array.isArray(paper.authors)
        ? paper.authors
        : String(paper.authors || '').split(',').map(s => s.trim()).filter(Boolean)
      const created = await onSavePaper?.({
        title: paper.title,
        abstract: paper.abstract || null,
        authors,
        doi: paper.doi || null,
        publication_year: typeof paper.year === 'number' && paper.year > 0 ? paper.year : null,
        journal: paper.venue || null,
        paper_url: paper.paper_url || null,
      })
      if (created) onToast?.(`Saved "${created.title}" to Supabase library.`)
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Unable to save paper.')
    } finally {
      setSavingId(null)
    }
  }

  const resetAll = () => {
    searchAbortRef.current?.abort()
    setQuery('')
    setAuthorFilter('')
    setYearFrom('')
    setYearTo('')
    setSourceFilter('all')
    setLiveResults(null)
    setSearchMeta({ sourcesUsed: [], warnings: [], cached: false })
    setSearchError('')
    setSelectedTopic('All')
    setSelectedVenue('All')
    setSortBy('citations')
    setCurrentPageNum(1)
  }

  return (
    <div className="discover-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><Compass size={14} /> OPENALEX &amp; SEMANTIC SCHOLAR DISCOVERY</div>
          <h2>Discover Research Papers</h2>
          <p>
            Search real academic publications across OpenAlex and Semantic Scholar with author/year filters,
            inspect abstracts, DOIs, and source links, and save papers directly to Supabase.
          </p>
        </div>

        <button className="btn secondary" onClick={resetAll}>
          Reset View
        </button>
      </div>

      <div className="tab-buttons" style={{ marginBottom: 14 }}>
        <button
          className={`analysis-tab-btn ${corpusMode === 'real' ? 'active' : ''}`}
          onClick={() => setCorpusMode('real')}
        >
          <Globe size={15} /> Live Academic Search &amp; Supabase Catalogue
        </button>
        <button
          className={`analysis-tab-btn ${corpusMode === 'sample' ? 'active' : ''}`}
          onClick={() => setCorpusMode('sample')}
        >
          <BookOpen size={15} /> Sample Reference Demo ({samplePapers.length})
        </button>
      </div>

      {corpusMode === 'sample' && (
        <div className="notice-box" style={{ marginBottom: 14 }}>
          <AlertCircle size={16} />
          <span>
            <b>Demonstration Sample Corpus:</b> These records are static reference examples only and are never mixed with real Supabase or live academic API data.
          </span>
        </div>
      )}

      <div className="discover-filter-card">
        <div className="search-field">
          <Search size={16} />
          <input
            placeholder="Search real academic papers by topic, title, or keyword (press Enter to search OpenAlex & Semantic Scholar)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAcademicSearch()
            }}
          />
          {query && <button className="clear-btn" onClick={() => setQuery('')}>×</button>}
        </div>

        <div className="filter-selects-row" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div className="select-wrap">
            <label>API Source:</label>
            <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
              <option value="all">OpenAlex + Semantic Scholar</option>
              <option value="openalex">OpenAlex Only</option>
              <option value="semantic_scholar">Semantic Scholar Only</option>
            </select>
          </div>

          <div className="select-wrap">
            <label>Author:</label>
            <input
              value={authorFilter}
              onChange={(e) => setAuthorFilter(e.target.value)}
              placeholder="e.g. Vaswani"
              style={{ width: 130, padding: '6px 10px', borderRadius: 8 }}
            />
          </div>

          <div className="select-wrap">
            <label>Years:</label>
            <input
              type="number"
              min={1900}
              max={2100}
              value={yearFrom}
              onChange={(e) => setYearFrom(e.target.value)}
              placeholder="From"
              style={{ width: 76, padding: '6px 8px', borderRadius: 8 }}
            />
            <span style={{ color: '#94a3b8' }}>–</span>
            <input
              type="number"
              min={1900}
              max={2100}
              value={yearTo}
              onChange={(e) => setYearTo(e.target.value)}
              placeholder="To"
              style={{ width: 76, padding: '6px 8px', borderRadius: 8 }}
            />
          </div>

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
            className="btn primary semantic-btn"
            onClick={handleAcademicSearch}
            disabled={searchLoading || !query.trim()}
          >
            {searchLoading ? <LoaderCircle size={14} className="spin" /> : <Globe size={14} />}
            Search Academic APIs
          </button>
        </div>
      </div>

      {searchError && (
        <div className="status-banner error" role="alert" style={{ marginBottom: 14 }}>
          <AlertCircle size={16} />
          <span>{searchError}</span>
        </div>
      )}

      {searchMeta.warnings.length > 0 && corpusMode === 'real' && (
        <div className="notice-box" style={{ marginBottom: 14 }}>
          <AlertCircle size={16} />
          <span>{searchMeta.warnings.join(' ')}</span>
        </div>
      )}

      <div className="discover-results-header">
        <span>
          Showing <b>{paginatedPapers.length}</b> of <b>{filteredPapers.length}</b> paper(s){' '}
          <span className="sample-tag" style={{ marginLeft: 8 }}>
            {corpusMode === 'sample'
              ? 'DEMONSTRATION SAMPLE CORPUS'
              : liveResults
                ? `LIVE API: ${(searchMeta.sourcesUsed.join(' + ') || 'ACADEMIC SEARCH').toUpperCase()}${searchMeta.cached ? ' (CACHED)' : ''}`
                : 'SUPABASE CATALOGUE'}
          </span>
        </span>
      </div>

      {filteredPapers.length === 0 ? (
        <div className="empty-panel">
          <Search size={32} />
          <h3>
            {corpusMode === 'real' && !liveResults && databaseCorpus.length === 0
              ? 'Search OpenAlex & Semantic Scholar Above'
              : 'No Papers Found'}
          </h3>
          <p>
            {corpusMode === 'real' && !liveResults && databaseCorpus.length === 0
              ? authUser
                ? 'Your Supabase catalogue has no shared papers matching filters yet. Enter a topic or title above and click "Search Academic APIs" to discover real publications.'
                : 'Enter a topic, title, or author above and click "Search Academic APIs" to discover real publications from OpenAlex and Semantic Scholar.'
              : 'No publications matched your search query and active filters.'}
          </p>
          {(liveResults || query || selectedTopic !== 'All' || selectedVenue !== 'All') && (
            <button className="btn primary" onClick={resetAll}>
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="paper-card-list">
            {paginatedPapers.map(paper => {
              const alreadySaved = authUser && !paper.isSample && userPapers.some(up => {
                const titleMatch = up.title?.trim().toLowerCase() === paper.title?.trim().toLowerCase()
                const doiMatch = paper.doi && up.doi && up.doi.trim().toLowerCase() === paper.doi.trim().toLowerCase()
                return titleMatch || doiMatch
              })
              return (
                <div className="paper-discover-card" key={paper.id}>
                  <div className="card-top-row">
                    <div className="card-badge-group">
                      {paper.isDatabase && <span className="status-pill green">Supabase</span>}
                      {paper.isSample && <span className="sample-tag">DEMO SAMPLE</span>}
                      {paper.isLiveApiResult && (
                        <span className="status-pill green">{paper.source || 'Live API'}</span>
                      )}
                      {paper.topic && <span className="topic-badge">{paper.topic}</span>}
                      <span className="venue-badge">{paper.venue} {paper.year || ''}</span>
                      {paper.doi && <span className="doi-tag">DOI: {paper.doi}</span>}
                    </div>

                    <div className="card-top-actions">
                      {paper.paper_url && (
                        <a
                          href={paper.paper_url}
                          target="_blank"
                          rel="noreferrer"
                          className="icon-btn"
                          title="Open source publication link"
                        >
                          <ExternalLink size={15} />
                        </a>
                      )}
                      <button
                        className="icon-btn cite-btn"
                        onClick={() => setSelectedPaperForCitation(paper)}
                        title="Cite Paper"
                      >
                        <BookOpen size={16} />
                      </button>
                      {!paper.isSample && (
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
                      )}
                    </div>
                  </div>

                  <h3 className="card-paper-title" onClick={() => onOpenPaper(paper)}>
                    {paper.title}
                  </h3>
                  <p className="card-authors">{paper.authors || 'Authors not listed'}</p>
                  <p className="card-abstract">{paper.abstract || 'Abstract unavailable from source API.'}</p>

                  <div className="card-bottom-bar">
                    <div className="citation-count-box">
                      <b>{typeof paper.citations === 'number' ? paper.citations.toLocaleString() : '—'}</b>
                      <small>Citations</small>
                    </div>

                    <div className="card-cta-group">
                      {!paper.isSample && (
                        <button
                          className="btn secondary small-btn"
                          disabled={savingId === paper.id || alreadySaved}
                          onClick={() => handleSaveToLibrary(paper)}
                        >
                          <Bookmark size={14} /> {alreadySaved ? 'In Library' : 'Save to Library'}
                        </button>
                      )}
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

          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, marginTop: 18 }}>
              <button
                className="btn secondary small-btn"
                disabled={safePage <= 1}
                onClick={() => setCurrentPageNum(p => Math.max(1, p - 1))}
              >
                <ChevronLeft size={14} /> Previous
              </button>
              <span style={{ fontSize: 13, color: '#cbd5e1' }}>
                Page {safePage} of {totalPages}
              </span>
              <button
                className="btn secondary small-btn"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPageNum(p => Math.min(totalPages, p + 1))}
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          )}
        </>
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
