import React, { useState, useEffect } from 'react'
import {
  Share2,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  AlertCircle,
  LoaderCircle,
  Search,
  ExternalLink,
  Calendar,
} from 'lucide-react'
import { fetchUserPaperCitations, lookupCitationsByMetadata } from '../services/researchService'

export default function CitationNetwork({ authUser = null, userPapers = [], onToast }) {
  const [selectedPaperId, setSelectedPaperId] = useState('')
  const [customTitle, setCustomTitle] = useState('')
  const [customDoi, setCustomDoi] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [citationData, setCitationData] = useState(null)

  useEffect(() => {
    if (userPapers.length > 0 && !selectedPaperId) {
      setSelectedPaperId(userPapers[0].id)
    }
  }, [userPapers, selectedPaperId])

  const handleFetchForLibraryPaper = async (paperId) => {
    if (!paperId || loading) return
    setLoading(true)
    setError('')
    try {
      const data = await fetchUserPaperCitations(paperId)
      setCitationData(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch citation network.')
      setCitationData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (authUser && selectedPaperId) {
      handleFetchForLibraryPaper(selectedPaperId)
    }
  }, [authUser, selectedPaperId])

  const handleLookupCustom = async (e) => {
    e.preventDefault()
    if ((!customTitle.trim() && !customDoi.trim()) || loading) return
    setLoading(true)
    setError('')
    try {
      const data = await lookupCitationsByMetadata({
        title: customTitle.trim(),
        doi: customDoi.trim() || null,
      })
      setCitationData(data)
      if (!data.found) {
        onToast?.('No indexed citation record found on OpenAlex or Semantic Scholar.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Citation lookup failed.')
    } finally {
      setLoading(false)
    }
  }

  const root = citationData?.paper || {}
  const incoming = citationData?.incoming_citations || []
  const outgoing = citationData?.outgoing_references || []

  return (
    <div className="citation-network-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><Share2 size={14} /> LIVE OPENALEX &amp; SEMANTIC SCHOLAR CITATIONS</div>
          <h2>Citation Network Explorer</h2>
          <p>
            Inspect real incoming citations and outgoing references for your saved papers or any publication
            by title/DOI. Missing or unindexed papers are reported honestly without fabricated counts.
          </p>
        </div>

        {authUser && userPapers.length > 0 && (
          <div className="citation-paper-selector">
            <span className="selector-label">Library Paper:</span>
            <select
              className="citation-select"
              value={selectedPaperId}
              onChange={(e) => setSelectedPaperId(e.target.value)}
            >
              {userPapers.map(p => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      <form className="create-note-card" onSubmit={handleLookupCustom} style={{ marginBottom: 18 }}>
        <div className="card-form-header">
          <h4><Search size={15} /> Look Up Citations by Title or DOI</h4>
        </div>
        <div className="form-row-3">
          <div className="form-group">
            <label>Paper Title</label>
            <input
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="e.g. Attention Is All You Need"
            />
          </div>
          <div className="form-group">
            <label>DOI (Optional, more exact)</label>
            <input
              value={customDoi}
              onChange={(e) => setCustomDoi(e.target.value)}
              placeholder="e.g. 10.48550/arXiv.1706.03762"
            />
          </div>
          <div className="form-group" style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button type="submit" className="btn primary" disabled={loading || (!customTitle.trim() && !customDoi.trim())}>
              {loading ? <LoaderCircle size={15} className="spin" /> : <Search size={15} />}
              Lookup Citations
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div className="status-banner error" role="alert" style={{ marginBottom: 14 }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="empty-panel">
          <LoaderCircle size={30} className="spin" />
          <h3>Querying OpenAlex &amp; Semantic Scholar...</h3>
        </div>
      ) : !citationData ? (
        <div className="empty-panel">
          <Share2 size={34} />
          <h3>No Paper Selected</h3>
          <p>Sign in with saved papers or enter a paper title / DOI above to inspect real citation links.</p>
        </div>
      ) : !citationData.found ? (
        <div className="empty-panel">
          <AlertCircle size={34} />
          <h3>Citation Record Not Found</h3>
          <p>{(citationData.warnings || []).join(' ') || 'This paper could not be matched in OpenAlex or Semantic Scholar.'}</p>
        </div>
      ) : (
        <>
          <div className="stat-grid" style={{ marginBottom: 18 }}>
            <div className="stat-card">
              <div className="stat-top">
                <span>Incoming Citations</span>
                <div className="stat-icon"><ArrowDownLeft size={16} /></div>
              </div>
              <div className="stat-value">
                {typeof root.citation_count === 'number' ? root.citation_count.toLocaleString() : '—'}
              </div>
              <small>Source: {citationData.source || 'Academic API'}</small>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Outgoing References</span>
                <div className="stat-icon"><ArrowUpRight size={16} /></div>
              </div>
              <div className="stat-value">
                {typeof root.reference_count === 'number' ? root.reference_count.toLocaleString() : outgoing.length}
              </div>
              <small>Indexed cited works</small>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Publication Venue</span>
                <div className="stat-icon"><Calendar size={16} /></div>
              </div>
              <div className="stat-value" style={{ fontSize: 16 }}>{root.venue || 'N/A'}</div>
              <small>Year {root.year || 'N/A'}</small>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Publication Link</span>
                <div className="stat-icon"><BookOpen size={16} /></div>
              </div>
              <div className="stat-value" style={{ fontSize: 14 }}>
                {root.doi || 'Matched Record'}
              </div>
              {root.paper_url ? (
                <a href={root.paper_url} target="_blank" rel="noreferrer" className="text-link">
                  Open Paper <ExternalLink size={12} />
                </a>
              ) : (
                <small>No external URL</small>
              )}
            </div>
          </div>

          <div className="dashboard-grid">
            <section className="panel">
              <div className="panel-title">
                <div className="flow-title-wrap">
                  <div className="flow-badge inflow"><ArrowDownLeft size={14} /> Incoming Citations ({incoming.length})</div>
                  <h3>Papers Citing This Work</h3>
                </div>
              </div>
              {incoming.length === 0 ? (
                <div className="trend-empty">No incoming citation records returned by the API.</div>
              ) : (
                <div className="flow-paper-list">
                  {incoming.map((paper, idx) => (
                    <div className="flow-paper-card" key={paper.id || idx}>
                      <div className="flow-paper-icon"><BookOpen size={16} /></div>
                      <div className="flow-paper-info">
                        <b>{paper.title}</b>
                        <span>
                          {(paper.authors || []).slice(0, 3).join(', ')}
                          {paper.year ? ` · ${paper.year}` : ''}
                          {paper.venue ? ` · ${paper.venue}` : ''}
                        </span>
                      </div>
                      <div className="flow-citations">
                        <b>{typeof paper.citations === 'number' ? paper.citations.toLocaleString() : '—'}</b>
                        <small>Citations</small>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="panel">
              <div className="panel-title">
                <div className="flow-title-wrap">
                  <div className="flow-badge outflow"><ArrowUpRight size={14} /> Outgoing References ({outgoing.length})</div>
                  <h3>Works Cited by This Paper</h3>
                </div>
              </div>
              {outgoing.length === 0 ? (
                <div className="trend-empty">No outgoing reference records returned by the API.</div>
              ) : (
                <div className="flow-paper-list">
                  {outgoing.map((paper, idx) => (
                    <div className="flow-paper-card" key={paper.id || idx}>
                      <div className="flow-paper-icon"><BookOpen size={16} /></div>
                      <div className="flow-paper-info">
                        <b>{paper.title}</b>
                        <span>
                          {(paper.authors || []).slice(0, 3).join(', ')}
                          {paper.year ? ` · ${paper.year}` : ''}
                          {paper.venue ? ` · ${paper.venue}` : ''}
                        </span>
                      </div>
                      <div className="flow-citations">
                        <b>{typeof paper.citations === 'number' ? paper.citations.toLocaleString() : '—'}</b>
                        <small>Citations</small>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  )
}
