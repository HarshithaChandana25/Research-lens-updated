import React from 'react'
import { AlertCircle, MessageSquare, Sparkles, UploadCloud } from 'lucide-react'

export default function ResearchAssistant({
  userPapers = [],
  analysisHistory = [],
  onNavigate,
}) {
  return (
    <div className="assistant-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><MessageSquare size={14} /> RESEARCH Q&A ASSISTANT</div>
          <h2>Research Assistant</h2>
          <p>
            Interactive multi-paper Q&A requires a dedicated backend conversational endpoint.
          </p>
        </div>
      </div>

      <div className="empty-panel">
        <AlertCircle size={36} />
        <h3>Backend Chat Endpoint Not Yet Implemented</h3>
        <p style={{ maxWidth: 560, margin: '8px auto 18px', lineHeight: 1.65 }}>
          The FastAPI backend currently provides PDF text extraction (<code>POST /api/pdf/upload</code>)
          and structured paper analysis (<code>POST /api/analysis/</code>), but does not yet implement
          a conversational Q&amp;A endpoint (e.g. <code>POST /api/assistant/chat</code>).
          Simulated responses have been removed so only verified backend results are shown.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button className="btn primary" onClick={() => onNavigate?.('Upload Papers')}>
            <UploadCloud size={15} /> Upload &amp; Analyze a PDF
          </button>
          <button className="btn secondary" onClick={() => onNavigate?.('AI Paper Analysis')}>
            <Sparkles size={15} /> View Saved Analyses ({analysisHistory.length})
          </button>
        </div>
        <small style={{ display: 'block', marginTop: 14, color: '#94a3b8' }}>
          Synced library papers: {userPapers.length} · Saved analyses: {analysisHistory.length}
        </small>
      </div>
    </div>
  )
}
