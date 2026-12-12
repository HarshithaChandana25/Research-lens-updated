import React, { useState, useRef } from 'react'
import {
  UploadCloud,
  FileText,
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Trash2,
  Sparkles,
  Bookmark,
  Eye,
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react'
import {
  validatePdfFile,
  uploadPdfForExtraction,
} from '../services/pdfService'
import { requestPaperAnalysis } from '../services/analysisService'
import { checkDuplicatePaper } from '../services/researchService'

function parseAuthorsList(rawAuthor) {
  if (Array.isArray(rawAuthor)) return rawAuthor.filter(Boolean)
  if (typeof rawAuthor !== 'string' || !rawAuthor.trim()) return []
  return rawAuthor.split(/[,;]/).map(s => s.trim()).filter(Boolean)
}

export default function UploadPapers({
  authUser = null,
  sessionUploads = [],
  userPapers = [],
  onExtracted,
  onSavePaper,
  onPersistAnalysis,
  onOpenAnalysis,
  onOpenAuth,
  onToast,
}) {
  const fileInputRef = useRef(null)
  const uploadInFlight = useRef(false)
  const analyzeInFlight = useRef(false)

  const [dragActive, setDragActive] = useState(false)
  const [selectedFile, setSelectedFile] = useState(null)
  const [uploadLoading, setUploadLoading] = useState(false)
  const [analyzingAndSaving, setAnalyzingAndSaving] = useState(false)
  const [savingPaper, setSavingPaper] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [duplicateMatches, setDuplicateMatches] = useState([])
  const [successResult, setSuccessResult] = useState(null)
  const [previewTab, setPreviewTab] = useState('metadata') // 'metadata' | 'text'

  const handleDrag = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processSelectedFile(e.dataTransfer.files[0])
    }
  }

  const handleFileInput = (e) => {
    if (e.target.files && e.target.files[0]) {
      processSelectedFile(e.target.files[0])
      e.target.value = ''
    }
  }

  const processSelectedFile = async (file) => {
    setErrorMessage('')
    setDuplicateMatches([])
    setSuccessResult(null)

    const validation = await validatePdfFile(file)
    if (!validation.valid) {
      setErrorMessage(validation.error)
      setSelectedFile(null)
      return
    }

    setSelectedFile(file)
  }

  const handleUploadAndExtract = async () => {
    if (!selectedFile || uploadInFlight.current) return

    uploadInFlight.current = true
    setUploadLoading(true)
    setErrorMessage('')
    setDuplicateMatches([])

    try {
      const result = await uploadPdfForExtraction(selectedFile)
      const uploadRecord = {
        id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        filename: result.filename,
        clientFilename: selectedFile.name,
        fileSize: selectedFile.size,
        total_pages: result.total_pages,
        metadata: result.metadata,
        full_text: result.full_text,
        pages: result.pages,
        createdAt: result.extractedAt,
      }

      // Check duplicates against authenticated user's Supabase library
      if (authUser) {
        const candidateTitle = result.metadata?.title || selectedFile.name.replace(/\.pdf$/i, '')
        try {
          const dupRes = await checkDuplicatePaper(candidateTitle, null)
          if (dupRes?.is_duplicate && Array.isArray(dupRes.matches)) {
            setDuplicateMatches(dupRes.matches)
          }
        } catch {
          // Duplicate check is non-blocking
        }
      }

      setSuccessResult(uploadRecord)
      onExtracted?.(uploadRecord)
      onToast?.(`Extracted text from ${selectedFile.name} via PyMuPDF.`)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'PDF extraction failed.')
    } finally {
      uploadInFlight.current = false
      setUploadLoading(false)
    }
  }

  const buildPaperPayload = (record, analysis = null) => {
    const title = (
      (analysis?.research_title && analysis.research_title !== 'Unable to Assess' ? analysis.research_title : '') ||
      record.metadata?.title ||
      record.clientFilename ||
      record.filename ||
      'Untitled Research Paper'
    ).replace(/\.pdf$/i, '').trim()

    const authors = Array.isArray(analysis?.authors) && analysis.authors.length
      ? analysis.authors
      : parseAuthorsList(record.metadata?.author)

    const abstract = analysis?.abstract && analysis.abstract !== 'Unable to Assess'
      ? analysis.abstract
      : record.full_text.slice(0, 1200)

    return {
      title,
      abstract,
      authors,
      journal: record.metadata?.subject || null,
    }
  }

  const handleSaveToSupabase = async () => {
    if (!successResult || savingPaper) return
    if (!authUser) {
      onOpenAuth?.('login')
      return
    }
    setSavingPaper(true)
    setErrorMessage('')
    try {
      const created = await onSavePaper?.(buildPaperPayload(successResult))
      if (created) {
        setSuccessResult(prev => ({ ...prev, paperId: created.id }))
        onToast?.(`Saved "${created.title}" to Supabase.`)
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save paper to Supabase.')
    } finally {
      setSavingPaper(false)
    }
  }

  const handleAnalyzeAndSave = async () => {
    if (!successResult || analyzeInFlight.current) return
    analyzeInFlight.current = true
    setAnalyzingAndSaving(true)
    setErrorMessage('')

    try {
      const analysisResp = await requestPaperAnalysis(successResult.full_text, successResult.pages)
      const analysis = analysisResp?.analysis
      if (!analysis) {
        throw new Error('Backend did not return a valid analysis payload.')
      }

      let savedPaperId = successResult.paperId || null
      if (authUser) {
        if (!savedPaperId) {
          const createdPaper = await onSavePaper?.(buildPaperPayload(successResult, analysis))
          savedPaperId = createdPaper?.id || null
        }
        await onPersistAnalysis?.(analysis, savedPaperId)
      }

      const enriched = {
        ...successResult,
        paperId: savedPaperId,
        analysis,
      }
      setSuccessResult(enriched)
      onToast?.(
        authUser
          ? 'Gemini analysis completed and saved to Supabase.'
          : 'Gemini analysis completed. Sign in to persist results to Supabase.',
      )
      onOpenAnalysis?.(enriched)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gemini analysis failed.')
    } finally {
      analyzeInFlight.current = false
      setAnalyzingAndSaving(false)
    }
  }

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`
  }

  return (
    <div className="upload-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><ShieldCheck size={14} /> PYMUPDF PDF EXTRACTION & GEMINI PIPELINE</div>
          <h2>Upload Research Papers</h2>
          <p>
            Upload a PDF to extract selectable text and page boundaries via FastAPI (PyMuPDF),
            run structured Gemini AI analysis, and save both the paper and analysis to Supabase.
          </p>
        </div>
        <div className="intro-badge">
          <span className="status-dot green" />
          <span>Max Size: 15 MB / PDF</span>
        </div>
      </div>

      {!authUser && (
        <div className="notice-box" style={{ marginBottom: 18 }}>
          <AlertCircle size={16} />
          <span>
            You can extract and analyze PDFs now, or{' '}
            <button type="button" className="text-link" onClick={onOpenAuth}>
              sign in
            </button>{' '}
            to save papers and analyses persistently to Supabase.
          </span>
        </div>
      )}

      <div className="upload-grid">
        <div className="upload-column-main">
          <div
            className={`dropzone-card ${dragActive ? 'drag-active' : ''} ${selectedFile ? 'has-file' : ''}`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              style={{ display: 'none' }}
              onChange={handleFileInput}
            />

            <div className="dropzone-icon-wrap">
              <UploadCloud size={38} />
            </div>

            <div className="dropzone-copy">
              <h3>{selectedFile ? selectedFile.name : 'Choose a PDF file or drag & drop it here'}</h3>
              <p>Supports text-based academic PDFs up to 15 MB (scanned image-only PDFs without OCR are rejected)</p>
            </div>

            <button
              type="button"
              className="btn secondary"
              onClick={(e) => {
                e.stopPropagation()
                fileInputRef.current?.click()
              }}
            >
              Browse Files
            </button>
          </div>

          {selectedFile && (
            <div className="selected-file-card">
              <div className="file-info-row">
                <div className="file-icon"><FileText size={20} /></div>
                <div className="file-meta">
                  <b>{selectedFile.name}</b>
                  <span>{formatFileSize(selectedFile.size)} • PDF Document</span>
                </div>
                <button
                  className="icon-btn"
                  onClick={() => {
                    setSelectedFile(null)
                    setSuccessResult(null)
                    setErrorMessage('')
                    setDuplicateMatches([])
                  }}
                  title="Remove file"
                >
                  <Trash2 size={16} />
                </button>
              </div>

              {errorMessage && (
                <div className="status-banner error" role="alert" style={{ marginTop: 12 }}>
                  <AlertCircle size={16} />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="upload-action-row">
                <button
                  className="btn primary"
                  disabled={uploadLoading || analyzingAndSaving}
                  onClick={handleUploadAndExtract}
                >
                  {uploadLoading ? (
                    <>
                      <LoaderCircle size={16} className="spin" /> Extracting Text...
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} /> Extract PDF via FastAPI
                    </>
                  )}
                </button>
                <span className="upload-note">Validates %PDF- signature and extracts page-by-page text</span>
              </div>
            </div>
          )}

          {!selectedFile && errorMessage && (
            <div className="status-banner error" role="alert" style={{ marginTop: 12 }}>
              <AlertCircle size={16} />
              <span>{errorMessage}</span>
            </div>
          )}

          {duplicateMatches.length > 0 && (
            <div className="notice-box" role="status" style={{ marginTop: 14 }}>
              <AlertTriangle size={16} />
              <span>
                Possible duplicate found in your Supabase library:{' '}
                <strong>{duplicateMatches.map(m => m.title).join(', ')}</strong>.
              </span>
            </div>
          )}

          {successResult && (
            <div className="extraction-result-card">
              <div className="result-header">
                <div className="result-header-left">
                  <CheckCircle2 size={18} className="success-icon" />
                  <div>
                    <h4>Extracted Manuscript</h4>
                    <p>
                      {successResult.total_pages} Pages • {successResult.full_text.length.toLocaleString()} Characters
                    </p>
                  </div>
                </div>
                <span className="status-pill green">FastAPI / PyMuPDF</span>
              </div>

              <div className="tab-pills">
                <button
                  className={`tab-pill ${previewTab === 'metadata' ? 'active' : ''}`}
                  onClick={() => setPreviewTab('metadata')}
                >
                  Extracted Metadata
                </button>
                <button
                  className={`tab-pill ${previewTab === 'text' ? 'active' : ''}`}
                  onClick={() => setPreviewTab('text')}
                >
                  Text Preview (Page 1)
                </button>
              </div>

              {previewTab === 'metadata' ? (
                <div className="metadata-table">
                  <div className="meta-row">
                    <b>Document Title</b>
                    <span>{successResult.metadata?.title || successResult.filename}</span>
                  </div>
                  <div className="meta-row">
                    <b>Author(s)</b>
                    <span>{successResult.metadata?.author || 'Not declared in PDF metadata'}</span>
                  </div>
                  <div className="meta-row">
                    <b>Subject / Field</b>
                    <span>{successResult.metadata?.subject || 'Not declared in PDF metadata'}</span>
                  </div>
                </div>
              ) : (
                <div className="text-preview-box">
                  <pre>
                    {successResult.pages?.[0]?.text || successResult.full_text.slice(0, 1500)}
                  </pre>
                </div>
              )}

              <div className="result-cta-strip">
                <button
                  className="btn primary"
                  disabled={analyzingAndSaving || savingPaper}
                  onClick={handleAnalyzeAndSave}
                >
                  {analyzingAndSaving ? (
                    <>
                      <LoaderCircle size={15} className="spin" /> Analyzing with Gemini...
                    </>
                  ) : (
                    <>
                      <Sparkles size={15} /> {authUser ? 'Run Gemini Analysis & Save' : 'Run Gemini Analysis'} <ArrowRight size={14} />
                    </>
                  )}
                </button>
                <button
                  className="btn secondary"
                  disabled={savingPaper || analyzingAndSaving || Boolean(successResult.paperId)}
                  onClick={handleSaveToSupabase}
                >
                  {savingPaper ? <LoaderCircle size={15} className="spin" /> : <Bookmark size={15} />}
                  {successResult.paperId ? 'Saved in Supabase' : 'Save Paper to Library'}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="upload-column-side">
          <div className="panel side-history-panel">
            <div className="panel-title">
              <div>
                <h3>Extracted in Session ({sessionUploads.length})</h3>
                <p>Active PDF extractions ready for Gemini analysis</p>
              </div>
            </div>

            {sessionUploads.length === 0 ? (
              <div className="empty-subtle">
                <FileText size={24} />
                <p>No PDFs extracted in this session yet.</p>
                <span>
                  {authUser
                    ? `You have ${userPapers.length} saved paper(s) in Supabase.`
                    : 'Upload a PDF to extract text and run AI analysis.'}
                </span>
              </div>
            ) : (
              <div className="history-items">
                {sessionUploads.map((item) => (
                  <div className="history-card" key={item.id}>
                    <div className="history-card-top">
                      <div className="history-icon"><FileText size={16} /></div>
                      <div className="history-title-wrap">
                        <b>{item.metadata?.title || item.clientFilename || item.filename}</b>
                        <span>
                          {item.total_pages ? `${item.total_pages} pages • ` : ''}
                          {new Date(item.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    </div>

                    <div className="history-card-actions">
                      <button
                        className="btn secondary small-btn"
                        onClick={() => onOpenAnalysis?.(item)}
                      >
                        <Sparkles size={13} /> Open in Analysis
                      </button>
                      <button
                        className="btn secondary small-btn"
                        onClick={() => {
                          setSuccessResult(item)
                          setPreviewTab('text')
                        }}
                      >
                        <Eye size={13} /> Preview Text
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
