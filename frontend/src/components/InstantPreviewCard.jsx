import React from 'react'
import { Clock3, Sparkles } from 'lucide-react'

const NOT_IDENTIFIED = 'Not identified yet'

function formatValue(value) {
  if (Array.isArray(value)) {
    return value.length ? value.join(', ') : NOT_IDENTIFIED
  }
  if (typeof value === 'string' && value.trim() && value.trim() !== 'Unable to Assess') {
    return value.trim()
  }
  return NOT_IDENTIFIED
}

export default function InstantPreviewCard({
  instantPreview = null,
  stage1Findings = null,
  isAnalyzing = false,
}) {
  if (!instantPreview && !stage1Findings) return null

  const activeData = stage1Findings || instantPreview
  const isStage1 = Boolean(stage1Findings)
  const labelText = isStage1
    ? 'Stage 1 Gemini Findings (AI-extracted – completing full analysis & reproducibility audit...)'
    : (instantPreview?.label || 'Preliminary local preview – not yet AI verified.')
  const durationMs = !isStage1 && typeof instantPreview?.preview_duration_ms === 'number'
    ? `${instantPreview.preview_duration_ms} ms`
    : null

  const rows = [
    { label: 'Title', value: formatValue(activeData?.research_title) },
    { label: 'Authors', value: formatValue(activeData?.authors) },
    { label: 'Abstract', value: formatValue(activeData?.abstract) },
    { label: 'Research Problem', value: formatValue(activeData?.research_problem) },
    { label: 'Objectives', value: formatValue(activeData?.research_objectives) },
    { label: 'Methodology', value: formatValue(activeData?.methodology) },
    { label: 'Key Findings', value: formatValue(activeData?.results_findings) },
  ]

  return (
    <div
      className="panel"
      style={{
        marginTop: 14,
        marginBottom: 14,
        borderColor: isStage1 ? 'rgba(56, 189, 248, 0.35)' : 'rgba(245, 158, 11, 0.35)',
        background: isStage1 ? 'rgba(56, 189, 248, 0.06)' : 'rgba(245, 158, 11, 0.06)',
      }}
      role="region"
      aria-label="Preliminary Paper Preview"
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {isStage1 ? <Sparkles size={15} color="#38bdf8" /> : <Clock3 size={15} color="#fbbf24" />}
          <b style={{ fontSize: 13, color: isStage1 ? '#7dd3fc' : '#fcd34d' }}>
            {labelText}
          </b>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {durationMs && (
            <span className="mini-tag" title="Local heuristic generation time">
              Generated in {durationMs}
            </span>
          )}
          {isAnalyzing && (
            <span className="sample-tag">FULL GEMINI ANALYSIS IN PROGRESS</span>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gap: 8, fontSize: 13, lineHeight: 1.5, color: '#cbd5e1' }}>
        {rows.map(row => (
          <div key={row.label}>
            <b style={{ color: '#e2e8f0' }}>{row.label}:</b>{' '}
            <span style={{ color: row.value === NOT_IDENTIFIED ? '#94a3b8' : '#cbd5e1' }}>
              {row.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
