import React, { useState, useEffect, useRef } from 'react'
import {
  Sparkles,
  FileText,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  BookOpen,
  Cpu,
  Layers,
  Database,
  Sliders,
  BarChart2,
  Award,
  ShieldAlert,
  Compass,
  Target,
  LoaderCircle,
  FileCode,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import {
  ANALYSIS_SECTIONS,
  streamPaperAnalysis,
} from '../services/analysisService'
import { exportAnalysisToMarkdown, exportAnalysisToJson } from '../utils/exportUtils'
import { ReproducibilityReport, ProcessingCoverage } from '../components/ResearchEvidence'
import InstantPreviewCard from '../components/InstantPreviewCard'

export default function PaperAnalysis({
  authUser = null,
  userPapers = [],
  sessionUploads = [],
  analysisHistory = [],
  samplePapers = [],
  activePaper = null,
  uploadedPaper = null,
  onSavePaper,
  onPersistAnalysis,
  onDeleteAnalysis,
  onOpenAuth,
  onToast,
  onNavigate,
}) {
  const analysisInFlight = useRef(false)
  const [selectedSource, setSelectedSource] = useState(null)
  const [analysis, setAnalysis] = useState(null)
  const [expandedSections, setExpandedSections] = useState(() => {
    const all = {}
    ANALYSIS_SECTIONS.forEach(s => { all[s.key] = true })
    return all
  })
  const [analyzing, setAnalyzing] = useState(false)
  const [streamProgress, setStreamProgress] = useState(null)
  const [instantPreview, setInstantPreview] = useState(null)
  const [stage1Preview, setStage1Preview] = useState(null)
  const [saving, setSaving] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const [activeTab, setActiveTab] = useState('sections') // 'sections' | 'evidence' | 'reproducibility'

  useEffect(() => {
    setAnalysisError('')
    setInstantPreview(uploadedPaper?.instant_preview || null)
    setStage1Preview(null)
    setStreamProgress(null)
    if (uploadedPaper) {
      setSelectedSource({
        kind: 'upload',
        id: uploadedPaper.paperId || uploadedPaper.id,
        paperId: uploadedPaper.paperId || null,
        title: uploadedPaper.metadata?.title || uploadedPaper.filename,
        authors: uploadedPaper.metadata?.author || 'Extracted PDF',
        full_text: uploadedPaper.full_text,
        pages: uploadedPaper.pages || [],
        instant_preview: uploadedPaper.instant_preview || null,
      })
      setAnalysis(uploadedPaper.analysis || null)
      return
    }

    if (activePaper) {
      const matchedSaved = analysisHistory.find(a => a.paper_id === activePaper.id)
      setSelectedSource({
        kind: activePaper.isSample ? 'sample' : 'paper',
        id: activePaper.id,
        paperId: typeof activePaper.id === 'string' ? activePaper.id : null,
        title: activePaper.title,
        authors: Array.isArray(activePaper.authors) ? activePaper.authors.join(', ') : activePaper.authors,
        year: activePaper.publication_year || activePaper.year,
        venue: activePaper.journal || activePaper.venue,
        doi: activePaper.doi,
        abstract: activePaper.abstract,
        full_text: activePaper.full_text || null,
        pages: activePaper.pages || [],
      })
      setAnalysis(matchedSaved || activePaper.analysis || null)
      return
    }

    if (analysisHistory.length > 0) {
      const latest = analysisHistory[0]
      setSelectedSource({
        kind: 'history',
        id: latest.id,
        paperId: latest.paper_id || null,
        title: latest.research_title || 'Saved Analysis',
        authors: Array.isArray(latest.authors) ? latest.authors.join(', ') : (latest.authors || 'Unknown'),
      })
      setAnalysis(latest)
      return
    }

    if (userPapers.length > 0) {
      const first = userPapers[0]
      setSelectedSource({
        kind: 'paper',
        id: first.id,
        paperId: first.id,
        title: first.title,
        authors: Array.isArray(first.authors) ? first.authors.join(', ') : (first.authors || ''),
        year: first.publication_year,
        venue: first.journal,
        doi: first.doi,
        abstract: first.abstract,
      })
      setAnalysis(null)
    }
  }, [activePaper, uploadedPaper, analysisHistory, userPapers])

  const toggleSection = (key) => {
    setExpandedSections(prev => ({ ...prev, [key]: !prev[key] }))
  }

  const toggleAll = (expand) => {
    const updated = {}
    ANALYSIS_SECTIONS.forEach(s => { updated[s.key] = expand })
    setExpandedSections(updated)
  }

  const handleRunGeminiAnalysis = async () => {
    if (analyzing || analysisInFlight.current) return
    if (!authUser) {
      onOpenAuth?.('login')
      onToast?.('Please sign in to run Gemini AI analysis.')
      return
    }
    const textToAnalyze = selectedSource?.full_text || ''
    if (!textToAnalyze.trim()) {
      setAnalysisError('Full extracted PDF text is required to run Gemini analysis. Upload a PDF on the Upload Papers page first.')
      return
    }

    analysisInFlight.current = true
    setAnalyzing(true)
    setInstantPreview(selectedSource?.instant_preview || null)
    setStage1Preview(null)
    setStreamProgress({ percent: 5, message: 'Generating preliminary local preview...' })
    setAnalysisError('')

    try {
      const result = await streamPaperAnalysis(
        textToAnalyze,
        selectedSource?.pages || [],
        (event) => {
          if (event.percent || event.message) {
            setStreamProgress({
              percent: event.percent || 15,
              message: event.message || 'Analyzing paper...',
            })
          }
          if (event.type === 'instant_preview' && event.preview) {
            setInstantPreview(event.preview)
          }
          if (event.type === 'stage1' && event.partial_analysis) {
            setStage1Preview(event.partial_analysis)
          }
        },
      )
      const nextAnalysis = result?.analysis
      if (!nextAnalysis) {
        throw new Error('Backend response did not include an analysis object.')
      }
      setAnalysis(nextAnalysis)
      setStage1Preview(null)
      setInstantPreview(null)

      if (authUser && onPersistAnalysis) {
        let targetPaperId = selectedSource?.paperId || null
        if (!targetPaperId && onSavePaper) {
          const created = await onSavePaper({
            title: (nextAnalysis.research_title && nextAnalysis.research_title !== 'Unable to Assess'
              ? nextAnalysis.research_title
              : selectedSource?.title) || 'Untitled Research Paper',
            abstract: nextAnalysis.abstract !== 'Unable to Assess' ? nextAnalysis.abstract : null,
            authors: Array.isArray(nextAnalysis.authors) ? nextAnalysis.authors : [],
          })
          targetPaperId = created?.id || null
        }
        await onPersistAnalysis(nextAnalysis, targetPaperId)
        onToast?.('Gemini analysis completed and saved to Supabase.')
      } else {
        onToast?.('Gemini analysis completed.')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Analysis request failed.'
      setAnalysisError(msg)
      onToast?.(msg)
    } finally {
      analysisInFlight.current = false
      setAnalyzing(false)
    }
  }

  const handleSaveCurrentAnalysis = async () => {
    if (!analysis || saving) return
    if (!authUser) {
      onOpenAuth?.('login')
      return
    }
    setSaving(true)
    setAnalysisError('')
    try {
      await onPersistAnalysis?.(analysis, selectedSource?.paperId || null)
      onToast?.('Analysis saved to Supabase.')
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Failed to save analysis.')
    } finally {
      setSaving(false)
    }
  }

  const getSectionIcon = (iconName) => {
    switch (iconName) {
      case 'FileText': return <FileText size={16} />
      case 'AlertCircle': return <AlertCircle size={16} />
      case 'Target': return <Target size={16} />
      case 'Cpu': return <Cpu size={16} />
      case 'Database': return <Database size={16} />
      case 'Layers': return <Layers size={16} />
      case 'Sliders': return <Sliders size={16} />
      case 'BarChart2': return <BarChart2 size={16} />
      case 'Award': return <Award size={16} />
      case 'ShieldAlert': return <ShieldAlert size={16} />
      case 'Compass': return <Compass size={16} />
      default: return <BookOpen size={16} />
    }
  }

  const completenessPct = analysis?.reporting_completeness?.percentage
  const formattedCompleteness =
    typeof completenessPct === 'number' && Number.isFinite(completenessPct)
      ? `${completenessPct}%`
      : '—'

  const checklistEvidence = Array.isArray(analysis?.reproducibility_checklist)
    ? analysis.reproducibility_checklist.filter(e => e.status === 'Reported' && e.evidence)
    : []

  const selectorValue = selectedSource ? `${selectedSource.kind}:${selectedSource.id}` : ''

  const handleSelectChange = (val) => {
    setAnalysisError('')
    const [kind, ...rest] = val.split(':')
    const id = rest.join(':')
    if (kind === 'upload') {
      const u = sessionUploads.find(x => String(x.id) === id)
      if (u) {
        setSelectedSource({
          kind: 'upload',
          id: u.id,
          paperId: u.paperId || null,
          title: u.metadata?.title || u.filename,
          authors: u.metadata?.author || 'Extracted PDF',
          full_text: u.full_text,
          pages: u.pages || [],
          instant_preview: u.instant_preview || null,
        })
        setInstantPreview(u.instant_preview || null)
        setStage1Preview(null)
        setAnalysis(u.analysis || null)
      }
    } else if (kind === 'history') {
      const h = analysisHistory.find(x => String(x.id) === id)
      if (h) {
        setSelectedSource({
          kind: 'history',
          id: h.id,
          paperId: h.paper_id || null,
          title: h.research_title || 'Saved Analysis',
          authors: Array.isArray(h.authors) ? h.authors.join(', ') : '',
        })
        setAnalysis(h)
      }
    } else if (kind === 'paper') {
      const p = userPapers.find(x => String(x.id) === id)
      if (p) {
        const matched = analysisHistory.find(a => a.paper_id === p.id)
        setSelectedSource({
          kind: 'paper',
          id: p.id,
          paperId: p.id,
          title: p.title,
          authors: Array.isArray(p.authors) ? p.authors.join(', ') : (p.authors || ''),
          year: p.publication_year,
          venue: p.journal,
          doi: p.doi,
        })
        setAnalysis(matched || null)
      }
    } else if (kind === 'sample') {
      const s = samplePapers.find(x => String(x.id) === id)
      if (s) {
        setSelectedSource({
          kind: 'sample',
          id: s.id,
          paperId: null,
          title: `${s.title} (Sample Reference)`,
          authors: s.authors,
          year: s.year,
          venue: s.venue,
          doi: s.doi,
        })
        setAnalysis(s.analysis || null)
      }
    }
  }

  return (
    <div className="analysis-page">
      <div className="analysis-hero-card">
        <div className="hero-top-row">
          <div className="paper-selector-wrap">
            <span className="selector-label">Active Paper / Saved Analysis:</span>
            <select
              className="paper-dropdown"
              value={selectorValue}
              onChange={(e) => handleSelectChange(e.target.value)}
            >
              {!selectorValue && <option value="">Select a paper or upload a PDF...</option>}
              {sessionUploads.length > 0 && (
                <optgroup label="Session PDF Extractions">
                  {sessionUploads.map(u => (
                    <option key={`upload:${u.id}`} value={`upload:${u.id}`}>
                      {u.metadata?.title || u.filename} (PDF)
                    </option>
                  ))}
                </optgroup>
              )}
              {analysisHistory.length > 0 && (
                <optgroup label="Saved Analyses (Supabase)">
                  {analysisHistory.map(a => (
                    <option key={`history:${a.id}`} value={`history:${a.id}`}>
                      {a.research_title || 'Saved Analysis'} ({a.created_at ? new Date(a.created_at).toLocaleDateString() : 'Saved'})
                    </option>
                  ))}
                </optgroup>
              )}
              {userPapers.length > 0 && (
                <optgroup label="My Supabase Papers">
                  {userPapers.map(p => (
                    <option key={`paper:${p.id}`} value={`paper:${p.id}`}>
                      {p.title}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Sample Reference Corpus">
                {samplePapers.map(s => (
                  <option key={`sample:${s.id}`} value={`sample:${s.id}`}>
                    [Sample] {s.title} ({s.year})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="hero-actions-row">
            {analysis && !analysis.id && authUser && selectedSource?.kind !== 'sample' && (
              <button
                className="btn secondary"
                disabled={saving}
                onClick={handleSaveCurrentAnalysis}
              >
                {saving ? <LoaderCircle size={15} className="spin" /> : <CheckCircle2 size={15} />}
                Save Analysis to Supabase
              </button>
            )}
            <button
              className="btn primary"
              disabled={analyzing || !selectedSource?.full_text}
              onClick={handleRunGeminiAnalysis}
              title={selectedSource?.full_text ? 'Run live Gemini analysis' : 'Upload a PDF to extract full text first'}
            >
              {analyzing ? (
                <>
                  <LoaderCircle size={15} className="spin" /> Analyzing ({streamProgress?.percent || 10}%)...
                </>
              ) : (
                <>
                  <Sparkles size={15} /> {analysis ? 'Re-run Gemini Analysis' : 'Run Gemini Analysis'}
                </>
              )}
            </button>
          </div>
        </div>

        {selectedSource ? (
          <div className="paper-meta-banner">
            <div className="paper-meta-main">
              {selectedSource.kind === 'sample' && <span className="sample-tag">SAMPLE REFERENCE</span>}
              {selectedSource.venue && <span className="venue-tag">{selectedSource.venue} {selectedSource.year || ''}</span>}
              {selectedSource.doi && <span className="doi-tag">DOI: {selectedSource.doi}</span>}
              <h2>{analysis?.research_title && analysis.research_title !== 'Unable to Assess' ? analysis.research_title : selectedSource.title}</h2>
              <p className="authors-text">
                {Array.isArray(analysis?.authors) && analysis.authors.length
                  ? analysis.authors.join(', ')
                  : (selectedSource.authors || 'Authors not specified')}
              </p>
            </div>

            <div className="paper-quick-stats">
              <div className="quick-stat">
                <b>{formattedCompleteness}</b>
                <span>Reporting Completeness</span>
              </div>
              <div className="quick-stat">
                <b>{analysis?.processing_coverage?.status || (analysis ? 'Verified' : 'Pending')}</b>
                <span>Coverage Status</span>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {analyzing && streamProgress && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 8 }}>
            <span>{streamProgress.message}</span>
            <b>{streamProgress.percent}%</b>
          </div>
          <div style={{ height: 6, borderRadius: 999, background: '#1e2033', overflow: 'hidden' }}>
            <div style={{ width: `${streamProgress.percent}%`, height: '100%', background: '#8b5cf6', transition: 'width 0.3s ease' }} />
          </div>
        </div>
      )}

      {!analysis && (
        <InstantPreviewCard
          instantPreview={instantPreview || selectedSource?.instant_preview}
          stage1Findings={stage1Preview}
          isAnalyzing={analyzing}
        />
      )}

      {selectedSource?.kind === 'sample' && (
        <div className="notice-box" style={{ marginBottom: 16 }}>
          <AlertCircle size={16} />
          <span>
            <b>Demonstration Sample Record:</b> This preloaded example illustrates the analysis schema. Upload a PDF to analyze real papers with Gemini and persist verified results to Supabase.
          </span>
        </div>
      )}

      {analysisError && (
        <div className="status-banner error" role="alert" style={{ marginBottom: 16 }}>
          <AlertCircle size={16} />
          <span>{analysisError}</span>
        </div>
      )}

      {!analysis ? (
        <div className="empty-panel">
          <FileText size={36} />
          <h3>No AI Analysis Available Yet</h3>
          <p>
            {selectedSource?.full_text
              ? 'This PDF has been extracted. Click "Run Gemini Analysis" above to analyze it with Gemini.'
              : 'Upload a research PDF to extract its full text and generate a real Gemini structured analysis.'}
          </p>
          {selectedSource?.full_text ? (
            <button className="btn primary" disabled={analyzing} onClick={handleRunGeminiAnalysis}>
              <Sparkles size={15} /> Run Gemini Analysis
            </button>
          ) : (
            <button className="btn primary" onClick={() => onNavigate('Upload Papers')}>
              <UploadCloud size={15} /> Go to Upload Papers
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="analysis-tabs-bar">
            <div className="tab-buttons">
              <button
                className={`analysis-tab-btn ${activeTab === 'sections' ? 'active' : ''}`}
                onClick={() => setActiveTab('sections')}
              >
                <Layers size={15} /> Structured Analysis (12 Sections)
              </button>
              <button
                className={`analysis-tab-btn ${activeTab === 'evidence' ? 'active' : ''}`}
                onClick={() => setActiveTab('evidence')}
              >
                <BookOpen size={15} /> Verified Evidence Citations ({checklistEvidence.length})
              </button>
              <button
                className={`analysis-tab-btn ${activeTab === 'reproducibility' ? 'active' : ''}`}
                onClick={() => setActiveTab('reproducibility')}
              >
                <CheckCircle2 size={15} /> Reproducibility &amp; Coverage
              </button>
            </div>

            <div className="export-dropdown-wrap">
              <button
                className="btn secondary small-btn"
                onClick={() => exportAnalysisToMarkdown(analysis, selectedSource?.title)}
              >
                <Download size={14} /> Export Markdown
              </button>
              <button
                className="btn secondary small-btn"
                onClick={() => exportAnalysisToJson(analysis, selectedSource?.title)}
              >
                <FileCode size={14} /> Export JSON
              </button>
            </div>
          </div>

          {activeTab === 'sections' && (
            <div className="sections-container">
              <div className="sections-controls">
                <span className="controls-label">
                  Structured synthesis grounded strictly in extracted text (unreported items marked &ldquo;Unable to Assess&rdquo;)
                </span>
                <div className="controls-buttons">
                  <button className="text-link-subtle" onClick={() => toggleAll(true)}>Expand All</button>
                  <span>•</span>
                  <button className="text-link-subtle" onClick={() => toggleAll(false)}>Collapse All</button>
                </div>
              </div>

              <div className="accordion-list">
                {ANALYSIS_SECTIONS.map((sec, idx) => {
                  const isExpanded = expandedSections[sec.key]
                  const content = analysis?.[sec.key] || 'Unable to Assess'
                  const isSummary = sec.key === 'paper_summary'
                  const isUnreported = content === 'Unable to Assess'

                  return (
                    <div className={`accordion-item ${isExpanded ? 'open' : ''}`} key={sec.key}>
                      <button className="accordion-header" onClick={() => toggleSection(sec.key)}>
                        <div className="accordion-title-wrap">
                          <span className="section-index">{idx + 1}</span>
                          <div className="section-icon">{getSectionIcon(sec.icon)}</div>
                          <b>{sec.label}</b>
                          <span className="mini-tag" style={{ marginLeft: 8 }}>
                            {isUnreported ? 'Not Reported' : isSummary ? 'AI Synthesis' : 'Extracted'}
                          </span>
                        </div>
                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </button>

                      {isExpanded && (
                        <div className="accordion-body">
                          <p className="section-content-text">{content}</p>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {activeTab === 'evidence' && (
            <div className="evidence-container">
              {checklistEvidence.length === 0 ? (
                <div className="empty-panel">
                  <BookOpen size={30} />
                  <h3>No Verified Verbatim Evidence Found</h3>
                  <p>No checklist items had verified quotes matching the supplied paper text.</p>
                </div>
              ) : (
                <div className="evidence-card-list">
                  {checklistEvidence.map((entry, idx) => (
                    <div className="evidence-ref-card" key={idx}>
                      <div className="evidence-ref-header">
                        <span className="evidence-section-pill">{entry.item}</span>
                        {entry.page_number && (
                          <span className="page-citation-pill">Page {entry.page_number}</span>
                        )}
                      </div>
                      <blockquote className="evidence-quote">&ldquo;{entry.evidence}&rdquo;</blockquote>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'reproducibility' && (
            <div className="repro-tab-wrap">
              <ReproducibilityReport analysis={analysis} />
              <ProcessingCoverage analysis={analysis} />
            </div>
          )}
        </>
      )}

      {authUser && analysisHistory.length > 0 && (
        <section className="panel analysis-history-panel" style={{ marginTop: 20 }}>
          <div className="evidence-heading">
            <div>
              <h3>Saved Analysis History (Supabase)</h3>
              <p>Persisted analyses linked to your account</p>
            </div>
          </div>
          <div className="analysis-history-list">
            {analysisHistory.map(record => (
              <article className="analysis-history-row" key={record.id}>
                <div>
                  <b>{record.research_title || 'Untitled Analysis'}</b>
                  <span>
                    {Array.isArray(record.authors) && record.authors.length ? record.authors.join(', ') : 'Authors unavailable'}
                    {' · '}
                    {record.created_at ? new Date(record.created_at).toLocaleString() : 'Saved'}
                  </span>
                </div>
                <button
                  className="btn secondary"
                  onClick={() => handleSelectChange(`history:${record.id}`)}
                >
                  Open
                </button>
                <button
                  className="icon-btn"
                  aria-label="Delete saved analysis"
                  onClick={() => onDeleteAnalysis?.(record.id)}
                >
                  <Trash2 size={16} />
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
