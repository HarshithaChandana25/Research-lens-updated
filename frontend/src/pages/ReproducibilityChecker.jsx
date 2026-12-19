import React, { useState, useMemo, useEffect } from 'react'
import {
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  FileText,
  AlertTriangle,
  Info,
  Download,
  UploadCloud,
} from 'lucide-react'
import { REPRODUCIBILITY_DIMENSIONS } from '../services/analysisService'

export default function ReproducibilityChecker({
  userPapers = [],
  analysisHistory = [],
  samplePapers = [],
  activePaper = null,
  onNavigate,
  onToast,
}) {
  const options = useMemo(() => {
    const items = []
    analysisHistory.forEach(a => {
      items.push({
        key: `analysis:${a.id}`,
        label: `${a.research_title || 'Saved Analysis'} (Supabase Analysis)`,
        title: a.research_title || 'Saved Analysis',
        authors: Array.isArray(a.authors) ? a.authors.join(', ') : (a.authors || ''),
        isSample: false,
        analysis: a,
      })
    })
    userPapers.forEach(p => {
      if (!analysisHistory.some(a => a.paper_id === p.id)) {
        items.push({
          key: `paper:${p.id}`,
          label: `${p.title} (Not Yet Analyzed)`,
          title: p.title,
          authors: Array.isArray(p.authors) ? p.authors.join(', ') : (p.authors || ''),
          isSample: false,
          analysis: null,
        })
      }
    })
    samplePapers.forEach(s => {
      items.push({
        key: `sample:${s.id}`,
        label: `[Sample] ${s.title} (${s.year})`,
        title: s.title,
        authors: s.authors,
        isSample: true,
        analysis: s.analysis || null,
      })
    })
    return items
  }, [analysisHistory, userPapers, samplePapers])

  const [selectedKey, setSelectedKey] = useState('')
  const [filterStatus, setFilterStatus] = useState('All')

  useEffect(() => {
    if (activePaper) {
      const match = options.find(
        o => o.key === `paper:${activePaper.id}` || o.key === `sample:${activePaper.id}`,
      )
      if (match) {
        setSelectedKey(match.key)
        return
      }
    }
    if (!selectedKey || !options.some(o => o.key === selectedKey)) {
      if (options.length > 0) setSelectedKey(options[0].key)
    }
  }, [activePaper, options, selectedKey])

  const selectedEntry = options.find(o => o.key === selectedKey) || null
  const analysis = selectedEntry?.analysis || null

  // Map backend checklist to canonical 10 items
  const rawChecklist = Array.isArray(analysis?.reproducibility_checklist)
    ? analysis.reproducibility_checklist
    : []

  const checklist = analysis
    ? REPRODUCIBILITY_DIMENSIONS.map(itemName => {
        const found = rawChecklist.find(
          e => typeof e?.item === 'string' && e.item.trim().toLowerCase() === itemName.toLowerCase(),
        )
        return found || { item: itemName, status: 'Unable to Assess', evidence: null, page_number: null }
      })
    : []

  const reportedItems = checklist.filter(c => c.status === 'Reported')
  const missingItems = checklist.filter(c => c.status === 'Not Found')
  const unableItems = checklist.filter(c => c.status === 'Unable to Assess')

  const backendCompleteness = analysis?.reporting_completeness
  const hasNumericPercentage =
    typeof backendCompleteness?.percentage === 'number' &&
    Number.isFinite(backendCompleteness.percentage)

  const completenessDisplay = hasNumericPercentage
    ? `${backendCompleteness.percentage}%`
    : '—'

  const filteredChecklist = checklist.filter(item =>
    filterStatus === 'All' ? true : item.status === filterStatus,
  )

  const handleExportAudit = () => {
    if (!analysis) return
    const summary = checklist
      .map(c => `- [${c.status}] ${c.item}${c.page_number ? ` (Page ${c.page_number})` : ''}: ${c.evidence || 'N/A'}`)
      .join('\n')
    navigator.clipboard?.writeText(summary)
    onToast?.('Reproducibility audit copied to clipboard.')
  }

  return (
    <div className="reproducibility-page">
      <div className="repro-disclaimer-banner">
        <Info size={18} className="disclaimer-icon" />
        <div>
          <b>Scientific Transparency Notice:</b>
          <p>
            {backendCompleteness?.note ||
              'This measures reporting completeness in the supplied paper text; it does not establish whether the results are reproducible.'}
          </p>
        </div>
      </div>

      <div className="repro-header-grid">
        <div className="paper-repro-select-card">
          <div className="selector-title">Select Paper for Reproducibility Audit:</div>
          <select
            className="repro-select"
            value={selectedKey}
            onChange={(e) => setSelectedKey(e.target.value)}
          >
            {options.some(o => !o.isSample) && (
              <optgroup label="Your Library & Saved Analyses">
                {options.filter(o => !o.isSample).map(opt => (
                  <option key={opt.key} value={opt.key}>{opt.label}</option>
                ))}
              </optgroup>
            )}
            {options.some(o => o.isSample) && (
              <optgroup label="Demonstration Sample Papers (Reference Only)">
                {options.filter(o => o.isSample).map(opt => (
                  <option key={opt.key} value={opt.key}>{opt.label}</option>
                ))}
              </optgroup>
            )}
          </select>

          {selectedEntry && (
            <div className="selected-paper-quick-info">
              <h4>
                {selectedEntry.title}{' '}
                {selectedEntry.isSample && <span className="sample-tag">DEMO SAMPLE</span>}
              </h4>
              <p>{selectedEntry.authors || 'Authors not listed'}</p>
            </div>
          )}
        </div>

        <div className="repro-score-card">
          <div className="score-circle-wrap">
            <div className="score-number">{completenessDisplay}</div>
            <div className="score-sub">Completeness</div>
          </div>
          <div className="score-breakdown-details">
            <b>10-Item Backend Documentation Score</b>
            <span>
              {analysis
                ? `${reportedItems.length} reported of ${reportedItems.length + missingItems.length} assessable items`
                : 'No backend analysis available for this paper'}
            </span>
            <div className="score-pill-row">
              <span className="score-pill green">{reportedItems.length} Reported</span>
              <span className="score-pill red">{missingItems.length} Not Found</span>
              <span className="score-pill gray">{unableItems.length} Unable to Assess</span>
            </div>
          </div>
        </div>
      </div>

      {selectedEntry?.isSample && (
        <div className="notice-box" style={{ marginBottom: 14 }}>
          <AlertCircle size={16} />
          <span>
            <b>Demonstration Sample Audit:</b> Showing a preloaded sample checklist for illustration. Upload and analyze your own PDF to generate a verified real paper audit.
          </span>
        </div>
      )}

      {!analysis ? (
        <div className="empty-panel">
          <AlertCircle size={32} />
          <h3>No Reproducibility Audit Available</h3>
          <p>Run Gemini analysis on an uploaded paper first to generate a verified 10-item checklist.</p>
          <button className="btn primary" onClick={() => onNavigate?.('Upload Papers')}>
            <UploadCloud size={15} /> Upload & Analyze Paper
          </button>
        </div>
      ) : (
        <>
          <div className="repro-filter-row">
            <div className="filter-buttons">
              {['All', 'Reported', 'Not Found', 'Unable to Assess'].map((status) => (
                <button
                  key={status}
                  className={`filter-btn ${filterStatus === status ? 'active' : ''}`}
                  onClick={() => setFilterStatus(status)}
                >
                  {status === 'All' && `All Items (${checklist.length})`}
                  {status === 'Reported' && `Reported (${reportedItems.length})`}
                  {status === 'Not Found' && `Not Found (${missingItems.length})`}
                  {status === 'Unable to Assess' && `Unable to Assess (${unableItems.length})`}
                </button>
              ))}
            </div>

            <button className="btn secondary small-btn" onClick={handleExportAudit}>
              <Download size={14} /> Copy Audit
            </button>
          </div>

          <div className="repro-checklist-grid">
            {filteredChecklist.map((entry, idx) => {
              const isReported = entry.status === 'Reported'
              const isMissing = entry.status === 'Not Found'

              return (
                <div className={`repro-audit-card ${entry.status.toLowerCase().replace(/\s+/g, '-')}`} key={idx}>
                  <div className="audit-card-top">
                    <div className="audit-dimension-name">
                      {isReported && <CheckCircle2 size={16} className="status-icon green" />}
                      {isMissing && <AlertCircle size={16} className="status-icon red" />}
                      {!isReported && !isMissing && <HelpCircle size={16} className="status-icon gray" />}
                      <b>{entry.item}</b>
                    </div>
                    <span className={`status-badge-pill ${entry.status.toLowerCase().replace(/\s+/g, '-')}`}>
                      {entry.status}
                    </span>
                  </div>

                  <div className="audit-evidence-block">
                    <p>
                      {entry.evidence || (isMissing
                        ? 'This item was not found in the analyzed paper text.'
                        : 'The backend could not assess this item from the supplied text.')}
                    </p>
                    {entry.page_number && (
                      <span className="audit-page-tag">
                        <FileText size={12} /> Page {entry.page_number}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {missingItems.length > 0 && (
            <div className="missing-expl-card">
              <div className="missing-expl-header">
                <AlertTriangle size={17} />
                <h4>Items Not Found in Analyzed Text</h4>
              </div>
              <div className="missing-gaps-list">
                {missingItems.map((m, idx) => (
                  <div className="gap-explanation-item" key={idx}>
                    <b>• {m.item}:</b>
                    <span>Not located in the supplied manuscript text.</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
