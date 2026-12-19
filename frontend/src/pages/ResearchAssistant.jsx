import React, { useState, useRef, useEffect } from 'react'
import {
  AlertCircle,
  MessageSquare,
  Send,
  Sparkles,
  UploadCloud,
  LoaderCircle,
  BookOpen,
} from 'lucide-react'
import { askResearchAssistant } from '../services/researchService'

export default function ResearchAssistant({
  authUser = null,
  userPapers = [],
  analysisHistory = [],
  sessionUploads = [],
  onOpenAuth,
  onNavigate,
}) {
  const [messages, setMessages] = useState([])
  const [question, setQuestion] = useState('')
  const [selectedPaperId, setSelectedPaperId] = useState('all')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const listEndRef = useRef(null)

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = async (e) => {
    e.preventDefault()
    if (!authUser) {
      onOpenAuth?.('login')
      return
    }
    const trimmed = question.trim()
    if (!trimmed || loading) return

    const userMsg = { role: 'user', content: trimmed }
    const nextHistory = [...messages, userMsg]
    setMessages(nextHistory)
    setQuestion('')
    setLoading(true)
    setError('')

    try {
      const res = await askResearchAssistant({
        question: trimmed,
        paperIds: selectedPaperId === 'all' ? null : [selectedPaperId],
        sessionPapers: sessionUploads.slice(0, 3).map(u => ({
          title: u.metadata?.title || u.filename || 'Session PDF',
          text: (u.full_text || '').slice(0, 30000),
        })),
        history: nextHistory.slice(-6).map(m => ({ role: m.role, content: m.content })),
      })

      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: res.answer,
          citations: res.citations || [],
          grounded: res.grounded,
          papersConsulted: res.papers_consulted,
        },
      ])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Research Assistant failed to respond.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="assistant-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><MessageSquare size={14} /> GROUNDED GEMINI RESEARCH ASSISTANT</div>
          <h2>Research Assistant</h2>
          <p>
            Ask questions grounded strictly in your saved Supabase papers, analyses, and session PDFs
            via <code>POST /api/assistant/chat</code> with paper citations.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            className="filter-select"
            value={selectedPaperId}
            onChange={(e) => setSelectedPaperId(e.target.value)}
            aria-label="Paper context scope"
          >
            <option value="all">All Library Papers ({userPapers.length}) + Session PDFs ({sessionUploads.length})</option>
            {userPapers.map(p => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        </div>
      </div>

      {!authUser ? (
        <div className="empty-panel">
          <MessageSquare size={36} />
          <h3>Sign In to Use the Research Assistant</h3>
          <p>Your assistant queries are grounded in your authenticated Supabase papers and analyses.</p>
          <button className="btn primary" onClick={onOpenAuth}>Sign In / Register</button>
        </div>
      ) : (
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {userPapers.length === 0 && sessionUploads.length === 0 && (
            <div className="notice-box">
              <AlertCircle size={16} />
              <span>
                Your library is empty.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate?.('Upload Papers')}>
                  Upload &amp; analyze a PDF
                </button>{' '}
                first so the assistant has paper content to cite.
              </span>
            </div>
          )}

          {error && (
            <div className="status-banner error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div style={{ minHeight: 280, maxHeight: 460, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, padding: 6 }}>
            {messages.length === 0 ? (
              <div className="empty-subtle" style={{ padding: '42px 16px' }}>
                <Sparkles size={28} />
                <p>Ask a question about methodologies, datasets, results, or limitations across your papers.</p>
                <small style={{ color: '#94a3b8' }}>
                  Context loaded: {userPapers.length} saved paper(s) · {analysisHistory.length} saved analysis(es) · {sessionUploads.length} session PDF(s)
                </small>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={idx}
                  style={{
                    alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                    maxWidth: '85%',
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: msg.role === 'user' ? 'rgba(139,92,246,0.22)' : '#171828',
                    border: '1px solid rgba(148,163,184,0.16)',
                  }}
                >
                  <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>
                    {msg.role === 'user' ? 'You' : `ResearchLens Assistant (${msg.papersConsulted ?? 0} paper(s) consulted)`}
                  </div>
                  <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, fontSize: 14, color: '#f1f5f9' }}>
                    {msg.content}
                  </div>
                  {Array.isArray(msg.citations) && msg.citations.length > 0 && (
                    <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(148,163,184,0.14)', fontSize: 12 }}>
                      <b style={{ color: '#a78bfa', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <BookOpen size={12} /> Referenced Papers:
                      </b>
                      <ul style={{ margin: '6px 0 0 16px', color: '#cbd5e1' }}>
                        {msg.citations.map((cit, cIdx) => (
                          <li key={cIdx}>
                            <b>{cit.paper_title}:</b> {cit.evidence_summary}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))
            )}
            <div ref={listEndRef} />
          </div>

          <form onSubmit={handleSend} style={{ display: 'flex', gap: 10 }}>
            <input
              style={{ flex: 1, padding: '10px 14px', borderRadius: 10 }}
              placeholder="Ask about datasets, experimental setups, limitations, or findings..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={loading}
            />
            <button type="submit" className="btn primary" disabled={loading || !question.trim()}>
              {loading ? <LoaderCircle size={15} className="spin" /> : <Send size={15} />}
              {loading ? 'Thinking...' : 'Ask'}
            </button>
          </form>

          {userPapers.length === 0 && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn secondary small-btn" onClick={() => onNavigate?.('Upload Papers')}>
                <UploadCloud size={14} /> Upload Paper
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
