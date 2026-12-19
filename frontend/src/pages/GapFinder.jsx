import React, { useState } from 'react'
import { AlertCircle, ShieldAlert, Compass, Target, UploadCloud, Sparkles, LoaderCircle } from 'lucide-react'
import { analyzeResearchGaps } from '../services/researchService'

export default function GapFinder({
  authUser = null,
  userPapers = [],
  analysisHistory = [],
  onOpenAuth,
  onNavigate,
  onToast,
}) {
  const [aiGaps, setAiGaps] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const realFindings = analysisHistory.map(a => {
    const missingChecklist = Array.isArray(a.reproducibility_checklist)
      ? a.reproducibility_checklist.filter(c => c.status === 'Not Found')
      : []
    return {
      id: a.id,
      title: a.research_title || 'Saved Analysis',
      limitations: a.limitations,
      futureScope: a.future_scope || a.future_work,
      missingItems: missingChecklist.map(c => c.item),
    }
  })

  const handleRunGapSynthesis = async () => {
    if (!authUser) {
      onOpenAuth?.('login')
      return
    }
    if (loading) return
    setLoading(true)
    setError('')
    try {
      const res = await analyzeResearchGaps(null)
      setAiGaps(res)
      onToast?.('AI research gap suggestions generated from your library.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate research gap analysis.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="gap-finder-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><Target size={14} /> LIMITATIONS &amp; AI GAP SYNTHESIS</div>
          <h2>Research Gap Finder</h2>
          <p>
            Inspect verified limitations and future scope extracted from your saved Gemini analyses, and
            optionally synthesize cross-paper research gaps using Gemini (<code>POST /api/gaps</code>).
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="gap-stats-strip">
            <div className="gap-stat-mini">
              <b>{analysisHistory.length} Analyses</b>
              <span>Saved records</span>
            </div>
            <div className="gap-stat-mini">
              <b>{userPapers.length} Papers</b>
              <span>In library</span>
            </div>
          </div>
          <button
            className="btn primary"
            disabled={loading || (!authUser && userPapers.length === 0)}
            onClick={handleRunGapSynthesis}
          >
            {loading ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} />}
            {loading ? 'Analyzing Gaps...' : 'Generate AI Gap Synthesis'}
          </button>
        </div>
      </div>

      {error && (
        <div className="status-banner error" role="alert" style={{ marginBottom: 14 }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {aiGaps && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div className="panel-title">
            <div>
              <h3>AI-Generated Cross-Paper Gap Suggestions</h3>
              <p>{aiGaps.disclaimer}</p>
            </div>
            <span className="sample-tag">AI-GENERATED HYPOTHESES</span>
          </div>

          <div className="limitations-grid" style={{ marginTop: 12 }}>
            {(aiGaps.underexplored_topics || []).length > 0 && (
              <div className="limitation-card">
                <h4>Underexplored Topics</h4>
                {aiGaps.underexplored_topics.map((item, i) => (
                  <p key={i} className="lim-impact">
                    <b>{item.topic}:</b> {item.rationale}
                  </p>
                ))}
              </div>
            )}
            {(aiGaps.methodological_limitations || []).length > 0 && (
              <div className="limitation-card">
                <h4>Methodological Limitations</h4>
                {aiGaps.methodological_limitations.map((item, i) => (
                  <p key={i} className="lim-impact">
                    <b>{item.limitation}</b>
                    {Array.isArray(item.affected_papers) && item.affected_papers.length > 0
                      ? ` (${item.affected_papers.join(', ')})`
                      : ''}
                  </p>
                ))}
              </div>
            )}
            {(aiGaps.dataset_limitations || []).length > 0 && (
              <div className="limitation-card">
                <h4>Dataset Limitations</h4>
                {aiGaps.dataset_limitations.map((item, i) => (
                  <p key={i} className="lim-impact">
                    <b>{item.limitation}</b>
                    {Array.isArray(item.affected_papers) && item.affected_papers.length > 0
                      ? ` (${item.affected_papers.join(', ')})`
                      : ''}
                  </p>
                ))}
              </div>
            )}
            {(aiGaps.conflicting_findings || []).length > 0 && (
              <div className="limitation-card">
                <h4>Potential Conflicting Findings</h4>
                {aiGaps.conflicting_findings.map((item, i) => (
                  <p key={i} className="lim-impact">
                    <b>{item.finding}</b>
                    {Array.isArray(item.papers_involved) && item.papers_involved.length > 0
                      ? ` (${item.papers_involved.join(', ')})`
                      : ''}
                  </p>
                ))}
              </div>
            )}
            {(aiGaps.future_directions || []).length > 0 && (
              <div className="limitation-card">
                <h4>Suggested Future Directions</h4>
                {aiGaps.future_directions.map((item, i) => (
                  <p key={i} className="lim-impact">
                    <b>{item.direction}:</b> {item.rationale}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {realFindings.length === 0 ? (
        <div className="empty-panel">
          <Target size={34} />
          <h3>No Saved Analyses to Inspect</h3>
          <p>Analyze a PDF with Gemini and save it to inspect extracted limitations and future research directions.</p>
          <button className="btn primary" onClick={() => onNavigate?.('Upload Papers')}>
            <UploadCloud size={15} /> Upload &amp; Analyze PDF
          </button>
        </div>
      ) : (
        <div className="limitations-grid">
          {realFindings.map(item => (
            <div className="limitation-card" key={item.id}>
              <h4>{item.title}</h4>
              <p className="lim-impact">
                <ShieldAlert size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                <b>Reported Limitations:</b> {item.limitations || 'Unable to Assess'}
              </p>
              <p className="lim-impact">
                <Compass size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                <b>Reported Future Scope:</b> {item.futureScope || 'Unable to Assess'}
              </p>
              {item.missingItems.length > 0 && (
                <div className="lim-models">
                  <b>Reproducibility Items Not Found ({item.missingItems.length}):</b>
                  <div className="model-pills">
                    {item.missingItems.map(m => (
                      <span key={m} className="model-pill">{m}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
