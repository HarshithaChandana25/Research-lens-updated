import React, { useState, useEffect } from 'react'
import {
  StickyNote,
  Highlighter,
  Plus,
  Trash2,
  Search,
  Download,
  Sparkles,
  BookOpen,
  LoaderCircle,
} from 'lucide-react'
import { downloadFile } from '../utils/exportUtils'

export default function ResearchNotes({
  authUser = null,
  notes = [],
  highlights = [],
  userPapers = [],
  onCreateNote,
  onDeleteNote,
  onSaveHighlight,
  onDeleteHighlight,
  onOpenAuth,
  onToast,
  onOpenPaper,
}) {
  const [activeTab, setActiveTab] = useState('notes')
  const [search, setSearch] = useState('')
  const [isCreatingNote, setIsCreatingNote] = useState(false)
  const [isCreatingHighlight, setIsCreatingHighlight] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [noteTitle, setNoteTitle] = useState('')
  const [notePaperId, setNotePaperId] = useState('')
  const [noteContent, setNoteContent] = useState('')

  const [hlQuote, setHlQuote] = useState('')
  const [hlPaperId, setHlPaperId] = useState('')
  const [hlPage, setHlPage] = useState(1)
  const [hlComment, setHlComment] = useState('')
  const [hlTag, setHlTag] = useState('Key Finding')

  useEffect(() => {
    if (userPapers.length > 0 && !notePaperId) setNotePaperId(userPapers[0].id)
    if (userPapers.length > 0 && !hlPaperId) setHlPaperId(userPapers[0].id)
  }, [userPapers, notePaperId, hlPaperId])

  const handleCreateNoteSubmit = async (e) => {
    e.preventDefault()
    if (!noteTitle.trim() || !noteContent.trim() || !notePaperId || submitting) return

    setSubmitting(true)
    setError('')
    try {
      await onCreateNote?.({
        paperId: notePaperId,
        noteTitle: noteTitle.trim(),
        noteContent: noteContent.trim(),
      })
      setNoteTitle('')
      setNoteContent('')
      setIsCreatingNote(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save note.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCreateHighlightSubmit = (e) => {
    e.preventDefault()
    if (!hlQuote.trim()) return

    const matchedPaper = userPapers.find(p => p.id === hlPaperId)
    const newHl = {
      id: `hl-${Date.now()}`,
      paperId: hlPaperId,
      paperTitle: matchedPaper ? matchedPaper.title : 'Research Paper',
      quote: hlQuote.trim(),
      page: Number(hlPage) || 1,
      comment: hlComment.trim(),
      tag: hlTag.trim() || 'Highlight',
      createdAt: new Date().toISOString(),
    }

    onSaveHighlight?.(newHl)
    setHlQuote('')
    setHlComment('')
    setIsCreatingHighlight(false)
    onToast?.('Highlight saved in browser storage.')
  }

  const filteredNotes = notes.filter(n => {
    const paper = userPapers.find(p => p.id === n.paper_id)
    return `${n.note_title || ''} ${n.note_content || ''} ${paper?.title || ''}`
      .toLowerCase()
      .includes(search.toLowerCase())
  })

  const filteredHighlights = highlights.filter(h =>
    `${h.quote} ${h.comment} ${h.paperTitle || ''} ${h.tag || ''}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  )

  const handleExportNotes = () => {
    let md = `# ResearchLens Persistent Research Notes\n\n`
    notes.forEach(n => {
      const paper = userPapers.find(p => p.id === n.paper_id)
      md += `## ${n.note_title}\n`
      md += `**Paper:** ${paper?.title || n.paper_id}\n`
      md += `**Date:** ${n.created_at ? new Date(n.created_at).toLocaleDateString() : 'Saved'}\n\n`
      md += `${n.note_content}\n\n---\n\n`
    })
    downloadFile(md, `researchlens-notes-${Date.now()}.md`, 'text/markdown')
    onToast?.('Research notes exported as Markdown.')
  }

  return (
    <div className="notes-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><StickyNote size={14} /> SUPABASE NOTES & BROWSER HIGHLIGHTS</div>
          <h2>Research Notes</h2>
          <p>
            Save persistent research notes linked to your Supabase papers via <code>/api/notes/</code>.
          </p>
        </div>

        <div className="notes-actions">
          <button className="btn secondary" disabled={notes.length === 0} onClick={handleExportNotes}>
            <Download size={15} /> Export Notes .md
          </button>
          {activeTab === 'notes' ? (
            <button
              className="btn primary"
              onClick={() => {
                if (!authUser) {
                  onOpenAuth?.('login')
                  return
                }
                setIsCreatingNote(true)
              }}
            >
              <Plus size={15} /> New Research Note
            </button>
          ) : (
            <button className="btn primary" onClick={() => setIsCreatingHighlight(true)}>
              <Plus size={15} /> Add Highlight
            </button>
          )}
        </div>
      </div>

      <div className="notes-nav-bar">
        <div className="tab-buttons">
          <button
            className={`analysis-tab-btn ${activeTab === 'notes' ? 'active' : ''}`}
            onClick={() => setActiveTab('notes')}
          >
            <StickyNote size={15} /> Supabase Notes ({notes.length})
          </button>
          <button
            className={`analysis-tab-btn ${activeTab === 'highlights' ? 'active' : ''}`}
            onClick={() => setActiveTab('highlights')}
          >
            <Highlighter size={15} /> Local Highlights ({highlights.length})
          </button>
        </div>

        <div className="search-field-mini">
          <Search size={15} />
          <input
            placeholder={`Search ${activeTab}...`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <div className="status-banner error" role="alert" style={{ marginBottom: 14 }}>
          <span>{error}</span>
        </div>
      )}

      {isCreatingNote && (
        <form className="create-note-card" onSubmit={handleCreateNoteSubmit}>
          <div className="card-form-header">
            <h4><StickyNote size={16} /> New Supabase Research Note</h4>
            <button type="button" className="icon-btn small" onClick={() => setIsCreatingNote(false)}>×</button>
          </div>

          {userPapers.length === 0 ? (
            <p className="pdf-status warning">
              Save at least one paper in your Supabase library before attaching a note.
            </p>
          ) : (
            <>
              <div className="form-group">
                <label>Note Title:</label>
                <input
                  placeholder="e.g. Hyperparameter sensitivity observations"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Linked Supabase Paper:</label>
                <select value={notePaperId} onChange={(e) => setNotePaperId(e.target.value)} required>
                  {userPapers.map(p => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Content:</label>
                <textarea
                  rows={4}
                  placeholder="Write your research observations..."
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  required
                />
              </div>

              <div className="form-actions-right">
                <button type="button" className="btn secondary" onClick={() => setIsCreatingNote(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn primary" disabled={submitting}>
                  {submitting && <LoaderCircle size={14} className="spin" />}
                  Save Note to Supabase
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {isCreatingHighlight && (
        <form className="create-note-card" onSubmit={handleCreateHighlightSubmit}>
          <div className="card-form-header">
            <h4><Highlighter size={16} /> Add Browser Highlight</h4>
            <button type="button" className="icon-btn small" onClick={() => setIsCreatingHighlight(false)}>×</button>
          </div>

          <div className="form-group">
            <label>Passage / Quote:</label>
            <textarea
              rows={3}
              placeholder="Paste exact excerpt from paper..."
              value={hlQuote}
              onChange={(e) => setHlQuote(e.target.value)}
              required
            />
          </div>

          <div className="form-row-3">
            <div className="form-group">
              <label>Source Paper:</label>
              <select value={hlPaperId} onChange={(e) => setHlPaperId(e.target.value)}>
                <option value="">General Paper</option>
                {userPapers.map(p => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Page Number:</label>
              <input type="number" min={1} value={hlPage} onChange={(e) => setHlPage(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Tag:</label>
              <input value={hlTag} onChange={(e) => setHlTag(e.target.value)} />
            </div>
          </div>

          <div className="form-group">
            <label>Comment (Optional):</label>
            <input value={hlComment} onChange={(e) => setHlComment(e.target.value)} />
          </div>

          <div className="form-actions-right">
            <button type="button" className="btn secondary" onClick={() => setIsCreatingHighlight(false)}>
              Cancel
            </button>
            <button type="submit" className="btn primary">Save Highlight</button>
          </div>
        </form>
      )}

      {activeTab === 'notes' && (
        !authUser ? (
          <div className="empty-panel">
            <StickyNote size={34} />
            <h3>Sign In to Manage Supabase Notes</h3>
            <p>Research notes are stored securely per authenticated user.</p>
            <button className="btn primary" onClick={onOpenAuth}>Sign In / Register</button>
          </div>
        ) : (
          <div className="notes-list-grid">
            {filteredNotes.length === 0 ? (
              <div className="empty-panel">
                <StickyNote size={34} />
                <h3>No Research Notes Yet</h3>
                <p>Create a note linked to one of your saved papers.</p>
                <button className="btn primary" onClick={() => setIsCreatingNote(true)}>
                  <Plus size={15} /> Create Note
                </button>
              </div>
            ) : (
              filteredNotes.map(note => {
                const match = userPapers.find(p => p.id === note.paper_id)
                return (
                  <div className="note-card" key={note.id}>
                    <div className="note-card-top">
                      <div className="note-meta-left">
                        <span className="linked-paper-pill">
                          <BookOpen size={12} /> {match?.title || note.paper_id}
                        </span>
                        {note.created_at && (
                          <small className="note-date">{new Date(note.created_at).toLocaleDateString()}</small>
                        )}
                      </div>

                      <button
                        className="icon-btn delete-btn"
                        onClick={() => onDeleteNote?.(note.id).catch(e => setError(e.message))}
                        title="Delete note"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <h4>{note.note_title}</h4>
                    <p className="note-content-body">{note.note_content}</p>

                    <div className="note-card-footer">
                      <span className="mini-tag">Supabase</span>
                      {match && (
                        <button className="text-link-subtle" onClick={() => onOpenPaper(match)}>
                          Open Paper <Sparkles size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )
      )}

      {activeTab === 'highlights' && (
        <div className="highlights-list-grid">
          {filteredHighlights.length === 0 ? (
            <div className="empty-panel">
              <Highlighter size={34} />
              <h3>No Browser Highlights</h3>
              <p>Browser-local passage excerpts can be stored here for quick reference.</p>
              <button className="btn primary" onClick={() => setIsCreatingHighlight(true)}>
                <Plus size={15} /> Add Highlight
              </button>
            </div>
          ) : (
            filteredHighlights.map(hl => (
              <div className="highlight-card" key={hl.id}>
                <div className="highlight-header">
                  <div className="hl-source-wrap">
                    <span className="hl-paper-badge">{hl.paperTitle}</span>
                    <span className="hl-page-badge">Page {hl.page}</span>
                    {hl.tag && <span className="hl-tag-badge">{hl.tag}</span>}
                  </div>
                  <button
                    className="icon-btn delete-btn"
                    onClick={() => onDeleteHighlight?.(hl.id)}
                    title="Delete highlight"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <blockquote className="highlight-quote">"{hl.quote}"</blockquote>
                {hl.comment && (
                  <div className="highlight-comment">
                    <b>Note:</b>
                    <p>{hl.comment}</p>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
