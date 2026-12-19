import React, { useState, useMemo, useEffect } from 'react'
import {
  GitCompareArrows,
  CheckCircle2,
  Plus,
  FileSpreadsheet,
  FileText,
  Trash2,
  Save,
  LoaderCircle,
  Sparkles,
} from 'lucide-react'
import { exportComparisonToMarkdown, exportComparisonToCSV } from '../utils/exportUtils'
import { analyzeComparisonWithAI } from '../services/researchService'

export default function ComparePapers({
  authUser = null,
  userPapers = [],
  analysisHistory = [],
  savedComparisons = [],
  onSaveComparison,
  onDeleteComparison,
  onOpenAuth,
  onToast,
}) {
  const comparablePapers = useMemo(() => {
    return userPapers.map(paper => {
      const analysis = analysisHistory.find(a => a.paper_id === paper.id) || null
      return {
        ...paper,
        authors: Array.isArray(paper.authors) ? paper.authors.join(', ') : (paper.authors || 'N/A'),
        year: paper.publication_year || 'N/A',
        venue: paper.journal || 'N/A',
        analysis,
      }
    })
  }, [userPapers, analysisHistory])

  const [selectedIds, setSelectedIds] = useState([])
  const [activeCategoryFilter, setActiveCategoryFilter] = useState('All')
  const [similarities, setSimilarities] = useState('')
  const [differences, setDifferences] = useState('')
  const [missingInfo, setMissingInfo] = useState('')
  const [keyTakeaways, setKeyTakeaways] = useState([])
  const [analyzingAi, setAnalyzingAi] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setSelectedIds(prev => {
      const valid = prev.filter(id => comparablePapers.some(p => p.id === id))
      if (valid.length >= 2) return valid
      return comparablePapers.slice(0, 2).map(p => p.id)
    })
  }, [comparablePapers])

  const toggleSelect = (id) => {
    setSelectedIds(current => {
      if (current.includes(id)) {
        if (current.length <= 2) {
          onToast?.('Select at least 2 papers to maintain a comparison.')
          return current
        }
        return current.filter(x => x !== id)
      }
      if (current.length >= 5) {
        onToast?.('You can compare a maximum of 5 papers simultaneously.')
        return current
      }
      return [...current, id]
    })
  }

  const selectedPapers = comparablePapers.filter(p => selectedIds.includes(p.id))

  const COMPARISON_CATEGORIES = [
    { id: 'problem', label: 'Research Problem', getter: p => p.analysis?.research_problem || 'Not analyzed yet' },
    { id: 'objectives', label: 'Research Objectives', getter: p => p.analysis?.research_objectives || p.analysis?.objectives || 'Not analyzed yet' },
    { id: 'methodologies', label: 'Methodology', getter: p => p.analysis?.methodology || 'Not analyzed yet' },
    { id: 'algorithms', label: 'Algorithms & Models', getter: p => p.analysis?.algorithms_models || p.analysis?.algorithms || 'Not analyzed yet' },
    { id: 'datasets', label: 'Datasets', getter: p => p.analysis?.dataset || p.analysis?.datasets || 'Not analyzed yet' },
    { id: 'setup', label: 'Experimental Setup', getter: p => p.analysis?.experimental_setup || 'Not analyzed yet' },
    { id: 'metrics', label: 'Evaluation Metrics', getter: p => p.analysis?.evaluation_metrics || 'Not analyzed yet' },
    { id: 'results', label: 'Results & Findings', getter: p => p.analysis?.results_findings || p.analysis?.results || 'Not analyzed yet' },
    { id: 'limitations', label: 'Limitations', getter: p => p.analysis?.limitations || 'Not analyzed yet' },
    { id: 'future_scope', label: 'Future Scope', getter: p => p.analysis?.future_scope || p.analysis?.future_work || 'Not analyzed yet' },
  ]

  const filteredCategories = activeCategoryFilter === 'All'
    ? COMPARISON_CATEGORIES
    : COMPARISON_CATEGORIES.filter(c => c.id === activeCategoryFilter)

  const handleAnalyzeWithGemini = async () => {
    if (!authUser) {
      onOpenAuth?.('login')
      return
    }
    if (selectedPapers.length < 2 || analyzingAi) return
    setAnalyzingAi(true)
    setError('')
    try {
      const res = await analyzeComparisonWithAI(selectedPapers.map(p => p.id))
      setSimilarities(res.similarities || '')
      setDifferences(res.differences || '')
      setMissingInfo(res.missing_information || '')
      setKeyTakeaways(Array.isArray(res.key_takeaways) ? res.key_takeaways : [])
      onToast?.('Gemini generated structured similarities & differences from your saved records.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate AI comparison.')
    } finally {
      setAnalyzingAi(false)
    }
  }

  const handleSaveToSupabase = async (e) => {
    e.preventDefault()
    if (!authUser) {
      onOpenAuth?.('login')
      return
    }
    if (selectedPapers.length < 2 || saving) return

    setSaving(true)
    setError('')
    try {
      const comparisonResult = {}
      COMPARISON_CATEGORIES.forEach(cat => {
        comparisonResult[cat.id] = selectedPapers.map(p => ({
          paper_id: p.id,
          title: p.title,
          value: cat.getter(p),
        }))
      })
      await onSaveComparison?.({
        paper1_id: selectedPapers[0].id,
        paper2_id: selectedPapers[1].id,
        comparison_result: comparisonResult,
        similarities: similarities.trim(),
        differences: differences.trim(),
        missing_information: missingInfo.trim(),
      })
      setSimilarities('')
      setDifferences('')
      setMissingInfo('')
      setKeyTakeaways([])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save comparison.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="compare-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><GitCompareArrows size={14} /> MULTI-PAPER COMPARISON MATRIX</div>
          <h2>Compare Papers</h2>
          <p>
            Compare 2–3 (up to 5) Supabase papers across 10 extracted dimensions, auto-synthesize similarities
            and differences with Gemini without fabricating missing fields, and save to <code>/api/comparisons/</code>.
          </p>
        </div>

        <div className="compare-top-actions">
          <button
            className="btn primary"
            disabled={!authUser || selectedPapers.length < 2 || analyzingAi}
            onClick={handleAnalyzeWithGemini}
          >
            {analyzingAi ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} />}
            {analyzingAi ? 'Comparing...' : 'Auto-Compare with Gemini'}
          </button>
          <button
            className="btn secondary"
            disabled={selectedPapers.length < 2}
            onClick={() => exportComparisonToCSV(selectedPapers, COMPARISON_CATEGORIES)}
          >
            <FileSpreadsheet size={15} /> Export CSV
          </button>
          <button
            className="btn secondary"
            disabled={selectedPapers.length < 2}
            onClick={() => exportComparisonToMarkdown(selectedPapers, COMPARISON_CATEGORIES)}
          >
            <FileText size={15} /> Export Markdown
          </button>
        </div>
      </div>

      {!authUser ? (
        <div className="empty-panel">
          <GitCompareArrows size={34} />
          <h3>Sign In to Compare Your Saved Papers</h3>
          <p>Comparisons are linked to your Supabase paper library and saved under your account.</p>
          <button className="btn primary" onClick={onOpenAuth}>Sign In / Register</button>
        </div>
      ) : comparablePapers.length < 2 ? (
        <div className="empty-panel">
          <GitCompareArrows size={34} />
          <h3>At Least 2 Saved Papers Required</h3>
          <p>Upload or save at least 2 papers in your Supabase library to build a side-by-side comparison.</p>
        </div>
      ) : (
        <>
          {error && (
            <div className="status-banner error" role="alert" style={{ marginBottom: 14 }}>
              <span>{error}</span>
            </div>
          )}

          <div className="compare-selector-section">
            <div className="selector-bar-header">
              <span>Select 2–5 papers to compare ({selectedIds.length}/5 selected):</span>
            </div>

            <div className="compare-paper-pills">
              {comparablePapers.map(p => {
                const isSelected = selectedIds.includes(p.id)
                return (
                  <button
                    key={p.id}
                    className={`compare-pill ${isSelected ? 'selected' : ''}`}
                    onClick={() => toggleSelect(p.id)}
                  >
                    <span className="pill-check">
                      {isSelected ? <CheckCircle2 size={14} /> : <Plus size={14} />}
                    </span>
                    <span className="pill-title">{p.title}</span>
                    <span className="pill-year">{p.year}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="compare-view-controls">
            <div className="category-filter-wrap">
              <span className="filter-label">Filter Category:</span>
              <select
                className="filter-select"
                value={activeCategoryFilter}
                onChange={(e) => setActiveCategoryFilter(e.target.value)}
              >
                <option value="All">All 10 Categories</option>
                {COMPARISON_CATEGORIES.map(c => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
          </div>

          {selectedPapers.length >= 2 && (
            <>
              <div className="compare-table-container">
                <table className="advanced-compare-table">
                  <thead>
                    <tr>
                      <th className="dim-col">Dimension</th>
                      {selectedPapers.map(p => (
                        <th key={p.id} className="paper-col">
                          <div className="table-paper-header">
                            <b>{p.title}</b>
                            <small>{p.authors} • {p.venue} {p.year}</small>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCategories.map(cat => (
                      <tr key={cat.id} className="cat-row">
                        <td className="cat-name-cell"><b>{cat.label}</b></td>
                        {selectedPapers.map(p => (
                          <td key={p.id} className="cat-data-cell">
                            <div className="cell-content">{cat.getter(p)}</div>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {keyTakeaways.length > 0 && (
                <div className="panel" style={{ marginTop: 16 }}>
                  <div className="panel-title">
                    <div>
                      <h3>AI Key Comparison Takeaways</h3>
                      <p>Grounded strictly in your saved paper records</p>
                    </div>
                    <span className="sample-tag">AI SYNTHESIS</span>
                  </div>
                  <ul style={{ margin: '10px 0 0 18px', lineHeight: 1.65, color: '#e2e8f0' }}>
                    {keyTakeaways.map((t, i) => <li key={i}>{t}</li>)}
                  </ul>
                </div>
              )}

              <form className="create-note-card" style={{ marginTop: 18 }} onSubmit={handleSaveToSupabase}>
                <div className="card-form-header">
                  <h4>Save Comparison Summary ({selectedPapers.map(p => p.title).join(' vs ')})</h4>
                </div>
                <div className="form-row-3">
                  <div className="form-group">
                    <label>Similarities</label>
                    <textarea rows={3} value={similarities} onChange={(e) => setSimilarities(e.target.value)} placeholder="Key shared methods or datasets..." />
                  </div>
                  <div className="form-group">
                    <label>Differences</label>
                    <textarea rows={3} value={differences} onChange={(e) => setDifferences(e.target.value)} placeholder="Key divergences..." />
                  </div>
                  <div className="form-group">
                    <label>Missing Information</label>
                    <textarea rows={3} value={missingInfo} onChange={(e) => setMissingInfo(e.target.value)} placeholder="Gaps noted across papers..." />
                  </div>
                </div>
                <div className="form-actions-right">
                  <button type="submit" className="btn primary" disabled={saving}>
                    {saving ? <LoaderCircle size={14} className="spin" /> : <Save size={14} />}
                    Save Comparison to Supabase
                  </button>
                </div>
              </form>
            </>
          )}

          {savedComparisons.length > 0 && (
            <section className="panel" style={{ marginTop: 18 }}>
              <div className="panel-title">
                <div>
                  <h3>Saved Comparisons ({savedComparisons.length})</h3>
                  <p>Persisted comparisons from <code>GET /api/comparisons/</code></p>
                </div>
              </div>
              <div className="analysis-history-list" style={{ marginTop: 12 }}>
                {savedComparisons.map(comp => {
                  const p1 = userPapers.find(p => p.id === comp.paper1_id)
                  const p2 = userPapers.find(p => p.id === comp.paper2_id)
                  return (
                    <article className="analysis-history-row" key={comp.id}>
                      <div>
                        <b>{p1?.title || comp.paper1_id} vs {p2?.title || comp.paper2_id}</b>
                        <span>
                          Similarities: {comp.similarities || '—'} · Differences: {comp.differences || '—'}
                        </span>
                      </div>
                      <button
                        className="icon-btn delete-btn"
                        onClick={() => onDeleteComparison?.(comp.id).catch(e => setError(e.message))}
                        title="Delete comparison"
                      >
                        <Trash2 size={15} />
                      </button>
                    </article>
                  )
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
