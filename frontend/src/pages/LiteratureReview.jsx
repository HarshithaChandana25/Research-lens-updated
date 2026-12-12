import React from 'react'
import { AlertCircle, BookOpenCheck, UploadCloud, Sparkles } from 'lucide-react'

export default function LiteratureReview({
  userPapers = [],
  analysisHistory = [],
  onNavigate,
}) {
  return (
    <div className="lit-review-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><BookOpenCheck size={14} /> MULTI-PAPER SYNTHESIS</div>
          <h2>Literature Review Builder</h2>
          <p>
            Automated multi-paper literature review drafting requires a dedicated backend synthesis endpoint.
          </p>
        </div>
      </div>

      <div className="empty-panel">
        <AlertCircle size={36} />
        <h3>Backend Literature Review Endpoint Not Yet Implemented</h3>
        <p style={{ maxWidth: 560, margin: '8px auto 18px', lineHeight: 1.65 }}>
          The hardcoded prototype literature review generator has been removed so fabricated essays
          are never presented as AI synthesis. To enable automated multi-paper drafting, a backend endpoint
          such as <code>POST /api/literature-review</code> is required.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button className="btn primary" onClick={() => onNavigate?.('Compare Papers')}>
            <Sparkles size={15} /> Compare Saved Papers ({userPapers.length})
          </button>
          <button className="btn secondary" onClick={() => onNavigate?.('Upload Papers')}>
            <UploadCloud size={15} /> Upload &amp; Analyze PDF ({analysisHistory.length} saved)
          </button>
        </div>
      </div>
    </div>
  )
}
