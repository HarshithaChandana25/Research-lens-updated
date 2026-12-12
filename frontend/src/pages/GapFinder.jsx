import React from 'react'
import { AlertCircle, ShieldAlert, Compass, Target, UploadCloud } from 'lucide-react'

export default function GapFinder({
  userPapers = [],
  analysisHistory = [],
  onNavigate,
}) {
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

  return (
    <div className="gap-finder-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><Target size={14} /> LIMITATIONS &amp; FUTURE SCOPE INSPECTOR</div>
          <h2>Research Gap Finder</h2>
          <p>
            Displays real limitations, future scope, and missing reproducibility items from your
            saved Gemini analyses. Automated cross-paper AI gap synthesis is not yet implemented on the backend.
          </p>
        </div>
        <div className="gap-stats-strip">
          <div className="gap-stat-mini">
            <b>{analysisHistory.length} Analyses</b>
            <span>Real Gemini records</span>
          </div>
          <div className="gap-stat-mini">
            <b>{userPapers.length} Papers</b>
            <span>In Supabase library</span>
          </div>
        </div>
      </div>

      <div className="notice-box" style={{ marginBottom: 18 }}>
        <AlertCircle size={16} />
        <span>
          Cross-paper contradiction detection and AI saturation scoring require a dedicated backend endpoint
          (e.g. <code>POST /api/gaps</code>), which is not implemented yet. Below are the verified
          <code>limitations</code>, <code>future_scope</code>, and <code>Not Found</code> checklist items
          extracted from your saved Gemini analyses.
        </span>
      </div>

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
                <b>Limitations:</b> {item.limitations || 'Unable to Assess'}
              </p>
              <p className="lim-impact">
                <Compass size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                <b>Future Scope:</b> {item.futureScope || 'Unable to Assess'}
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
