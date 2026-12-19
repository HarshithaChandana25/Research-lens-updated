import React, { useState, useEffect } from 'react'
import {
  AlertCircle,
  BookOpenCheck,
  UploadCloud,
  Sparkles,
  CheckCircle2,
  Plus,
  Download,
  LoaderCircle,
} from 'lucide-react'
import { generateLiteratureReview } from '../services/researchService'
import { downloadFile } from '../utils/exportUtils'

export default function LiteratureReview({
  authUser = null,
  userPapers = [],
  analysisHistory = [],
  onOpenAuth,
  onNavigate,
  onToast,
}) {
  const [selectedIds, setSelectedIds] = useState([])
  const [topic, setTopic] = useState('')
  const [style, setStyle] = useState('thematic')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState(null)

  useEffect(() => {
    setSelectedIds(prev => {
      const valid = prev.filter(id => userPapers.some(p => p.id === id))
      if (valid.length > 0) return valid
      return userPapers.slice(0, 5).map(p => p.id)
    })
  }, [userPapers])

  const togglePaper = (id) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    )
  }

  const handleGenerate = async (e) => {
    e.preventDefault()
    if (!authUser) {
      onOpenAuth?.('login')
      return
    }
    if (selectedIds.length === 0 || loading) return
    setLoading(true)
    setError('')
    try {
      const res = await generateLiteratureReview({
        paperIds: selectedIds,
        topic: topic.trim(),
        style,
      })
      setDraft(res)
      onToast?.('Literature review draft generated from selected papers.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate literature review.')
    } finally {
      setLoading(false)
    }
  }

  const handleExportMarkdown = () => {
    if (!draft?.review) return
    const r = draft.review
    let md = `# ${r.title}\n\n> ${draft.disclaimer}\n\n`
    md += `## Extracted Findings by Paper (Reported Facts)\n\n`
    ;(r.extracted_findings_by_paper || []).forEach(item => {
      md += `### ${item.title}${item.year ? ` (${item.year})` : ''}\n`
      md += `- **Problem:** ${item.reported_problem}\n`
      md += `- **Methodology:** ${item.reported_methodology}\n`
      md += `- **Results:** ${item.reported_results}\n`
      md += `- **Limitations:** ${item.reported_limitations}\n\n`
    })
    md += `## Thematic Synthesis (AI-Generated Draft)\n\n${r.thematic_synthesis}\n\n`
    md += `## Methodological Comparison (AI-Generated Draft)\n\n${r.methodological_comparison}\n\n`
    if ((r.open_challenges || []).length > 0) {
      md += `## Open Challenges\n\n${r.open_challenges.map(c => `- ${c}`).join('\n')}\n\n`
    }
    md += `## Conclusion\n\n${r.conclusion}\n`
    downloadFile(md, `literature-review-${Date.now()}.md`, 'text/markdown')
    onToast?.('Literature review exported as Markdown.')
  }

  return (
    <div className="lit-review-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><BookOpenCheck size={14} /> STRUCTURED LITERATURE REVIEW WORKSPACE</div>
          <h2>Literature Review Builder</h2>
          <p>
            Select papers from your Supabase library to organize extracted findings and generate a
            structured literature review draft via Gemini (<code>POST /api/literature-review</code>).
          </p>
        </div>

        {draft?.review && (
          <button className="btn secondary" onClick={handleExportMarkdown}>
            <Download size={15} /> Export Markdown
          </button>
        )}
      </div>

      {!authUser ? (
        <div className="empty-panel">
          <BookOpenCheck size={36} />
          <h3>Sign In to Build Literature Reviews</h3>
          <p>Literature reviews synthesize papers and analyses stored in your Supabase library.</p>
          <button className="btn primary" onClick={onOpenAuth}>Sign In / Register</button>
        </div>
      ) : userPapers.length === 0 ? (
        <div className="empty-panel">
          <AlertCircle size={36} />
          <h3>No Saved Papers in Library</h3>
          <p>Upload PDFs or save papers from Discover Papers before building a literature review.</p>
          <button className="btn primary" onClick={() => onNavigate?.('Upload Papers')}>
            <UploadCloud size={15} /> Upload &amp; Analyze PDF
          </button>
        </div>
      ) : (
        <>
          {error && (
            <div className="status-banner error" role="alert" style={{ marginBottom: 14 }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <form className="create-note-card" onSubmit={handleGenerate} style={{ marginBottom: 18 }}>
            <div className="card-form-header">
              <h4>Select Papers ({selectedIds.length} selected)</h4>
            </div>

            <div className="compare-paper-pills" style={{ marginBottom: 14 }}>
              {userPapers.map(p => {
                const isSelected = selectedIds.includes(p.id)
                const hasAnalysis = analysisHistory.some(a => a.paper_id === p.id)
                return (
                  <button
                    type="button"
                    key={p.id}
                    className={`compare-pill ${isSelected ? 'selected' : ''}`}
                    onClick={() => togglePaper(p.id)}
                  >
                    <span className="pill-check">
                      {isSelected ? <CheckCircle2 size={14} /> : <Plus size={14} />}
                    </span>
                    <span className="pill-title">{p.title}</span>
                    <span className="pill-year">{hasAnalysis ? 'Analyzed' : (p.publication_year || 'Metadata')}</span>
                  </button>
                )
              })}
            </div>

            <div className="form-row-3">
              <div className="form-group" style={{ gridColumn: 'span 2' }}>
                <label>Review Topic / Focus Question (Optional)</label>
                <input
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Efficiency and reproducibility trade-offs in attention architectures"
                />
              </div>
              <div className="form-group">
                <label>Structure Style</label>
                <select value={style} onChange={(e) => setStyle(e.target.value)}>
                  <option value="thematic">Thematic Synthesis</option>
                  <option value="chronological">Chronological Evolution</option>
                  <option value="methodological">Methodological Comparison</option>
                </select>
              </div>
            </div>

            <div className="form-actions-right">
              <button type="submit" className="btn primary" disabled={loading || selectedIds.length === 0}>
                {loading ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} />}
                {loading ? 'Generating Draft...' : 'Generate Literature Review Draft'}
              </button>
            </div>
          </form>

          {draft?.review && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="notice-box">
                <AlertCircle size={16} />
                <span>{draft.disclaimer}</span>
              </div>

              <div className="panel">
                <div className="panel-title">
                  <div>
                    <h3>{draft.review.title}</h3>
                    <p>1. Extracted Paper Findings (Grounded in Saved Analyses &amp; Metadata)</p>
                  </div>
                  <span className="status-pill green">EXTRACTED FACTS</span>
                </div>
                <div className="limitations-grid" style={{ marginTop: 12 }}>
                  {(draft.review.extracted_findings_by_paper || []).map((item, idx) => (
                    <div className="limitation-card" key={idx}>
                      <h4>{item.title} {item.year ? `(${item.year})` : ''}</h4>
                      <p className="lim-impact"><b>Problem:</b> {item.reported_problem}</p>
                      <p className="lim-impact"><b>Methodology:</b> {item.reported_methodology}</p>
                      <p className="lim-impact"><b>Results:</b> {item.reported_results}</p>
                      <p className="lim-impact"><b>Limitations:</b> {item.reported_limitations}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="panel">
                <div className="panel-title">
                  <div>
                    <h3>2. Thematic Synthesis &amp; Methodological Comparison</h3>
                    <p>AI-generated synthesis draft based on the extracted records above</p>
                  </div>
                  <span className="sample-tag">AI SYNTHESIS DRAFT</span>
                </div>
                <div style={{ marginTop: 12, lineHeight: 1.7, color: '#e2e8f0', whiteSpace: 'pre-line' }}>
                  <p><b>Thematic Synthesis:</b><br />{draft.review.thematic_synthesis}</p>
                  <p style={{ marginTop: 12 }}><b>Methodological Comparison:</b><br />{draft.review.methodological_comparison}</p>
                  {(draft.review.open_challenges || []).length > 0 && (
                    <div style={{ marginTop: 12 }}>
                      <b>Open Challenges:</b>
                      <ul style={{ marginLeft: 18 }}>
                        {draft.review.open_challenges.map((c, i) => <li key={i}>{c}</li>)}
                      </ul>
                    </div>
                  )}
                  <p style={{ marginTop: 12 }}><b>Conclusion:</b><br />{draft.review.conclusion}</p>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
