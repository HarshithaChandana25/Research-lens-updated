import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import './App.css'

// Layout
import Sidebar from './components/layout/Sidebar'
import Topbar from './components/layout/Topbar'
import AuthModal from './components/AuthModal'

// Pages
import Dashboard from './pages/Dashboard'
import DiscoverPapers from './pages/DiscoverPapers'
import UploadPapers from './pages/UploadPapers'
import MyLibrary from './pages/MyLibrary'
import SavedPapers from './pages/SavedPapers'
import PaperAnalysis from './pages/PaperAnalysis'
import ResearchAssistant from './pages/ResearchAssistant'
import GapFinder from './pages/GapFinder'
import ReproducibilityChecker from './pages/ReproducibilityChecker'
import ComparePapers from './pages/ComparePapers'
import KnowledgeGraph from './pages/KnowledgeGraph'
import CitationNetwork from './pages/CitationNetwork'
import LiteratureReview from './pages/LiteratureReview'
import ResearchTimeline from './pages/ResearchTimeline'
import ResearchNotes from './pages/ResearchNotes'
import Settings from './pages/Settings'

// Data & Services
import { SAMPLE_PAPERS } from './data/samplePapers'
import { registerUnauthorizedHandler } from './services/api'
import { fetchCurrentUser, getCachedSession, logoutUser } from './services/authService'
import {
  fetchAnalysisHistory,
  saveAnalysisRecord,
  deleteAnalysisRecord,
} from './services/analysisService'
import {
  createPaper,
  fetchUserPapers,
  fetchDiscoverPapers,
  deleteUserPaper,
  fetchCollections,
  createCollection,
  addPaperToCollection,
  removePaperFromCollection,
  fetchNotes,
  createNote,
  deleteNote,
  fetchComparisons,
  createComparison,
  deleteComparison,
  fetchRelationships,
  createRelationship,
  fetchKnowledgeGraph,
  fetchResearchTrends,
  exportPapersCsvFromBackend,
} from './services/researchService'
import {
  getStoredHighlights,
  saveStoredHighlights,
  logActivity,
  getRecentActivity,
} from './services/storageService'
import { downloadFile } from './utils/exportUtils'

import { CheckCircle2 } from 'lucide-react'

export default function App() {
  const [currentPage, setCurrentPage] = useState('Dashboard')
  const [samplePapers] = useState(SAMPLE_PAPERS)

  // Auth & User-owned Supabase state
  const [authUser, setAuthUser] = useState(() => getCachedSession()?.user || null)
  const [authModalMode, setAuthModalMode] = useState(null) // null | 'login' | 'register'
  const [syncLoading, setSyncLoading] = useState(false)
  const [syncError, setSyncError] = useState('')

  const [userPapers, setUserPapers] = useState([])
  const [databasePapers, setDatabasePapers] = useState([])
  const [sessionUploads, setSessionUploads] = useState([]) // Extracted text in active memory (not persisted in localStorage)
  const [analysisHistory, setAnalysisHistory] = useState([])
  const [collections, setCollections] = useState([])
  const [notes, setNotes] = useState([])
  const [comparisons, setComparisons] = useState([])
  const [relationships, setRelationships] = useState([])
  const [knowledgeGraph, setKnowledgeGraph] = useState(null)
  const [researchTrends, setResearchTrends] = useState(null)

  // Non-sensitive local UI state
  const [highlights, setHighlights] = useState(() => getStoredHighlights())
  const [recentActivities, setRecentActivities] = useState(() => getRecentActivity())

  const [activePaper, setActivePaper] = useState(null)
  const [activeUpload, setActiveUpload] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState('')
  const toastTimerRef = useRef(null)

  const showToast = useCallback((msg) => {
    setToastMessage(msg)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToastMessage(''), 3200)
  }, [])

  const clearUserWorkspace = useCallback(() => {
    setUserPapers([])
    setSessionUploads([])
    setAnalysisHistory([])
    setCollections([])
    setNotes([])
    setComparisons([])
    setRelationships([])
    setKnowledgeGraph(null)
    setResearchTrends(null)
    setActiveUpload(null)
    setActivePaper(null)
    setSyncError('')
  }, [])

  const loadUserWorkspace = useCallback(async () => {
    setSyncLoading(true)
    setSyncError('')
    try {
      const [
        papersRes,
        discoverRes,
        analysesRes,
        collectionsRes,
        notesRes,
        comparisonsRes,
        relsRes,
        graphRes,
        trendsRes,
      ] = await Promise.all([
        fetchUserPapers(),
        fetchDiscoverPapers().catch(() => ({ papers: [] })),
        fetchAnalysisHistory(),
        fetchCollections(),
        fetchNotes(),
        fetchComparisons(),
        fetchRelationships(),
        fetchKnowledgeGraph(),
        fetchResearchTrends(),
      ])

      setUserPapers(papersRes?.papers || [])
      setDatabasePapers(discoverRes?.papers || [])
      setAnalysisHistory(analysesRes?.analyses || [])
      setCollections(collectionsRes?.collections || [])
      setNotes(notesRes?.notes || [])
      setComparisons(comparisonsRes?.comparisons || [])
      setRelationships(relsRes?.relationships || [])
      setKnowledgeGraph(graphRes || null)
      setResearchTrends(trendsRes || null)
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Unable to load workspace from backend.')
    } finally {
      setSyncLoading(false)
    }
  }, [])

  // Register global 401 handler for expired/invalid Bearer sessions
  useEffect(() => {
    registerUnauthorizedHandler((message) => {
      setAuthUser(null)
      clearUserWorkspace()
      showToast(message || 'Session expired. Please sign in again.')
    })
    return () => registerUnauthorizedHandler(null)
  }, [clearUserWorkspace, showToast])

  // Verify cached session on startup
  useEffect(() => {
    const cached = getCachedSession()
    if (!cached) return
    fetchCurrentUser()
      .then((user) => {
        if (user) {
          setAuthUser(user)
          loadUserWorkspace()
        }
      })
      .catch(() => {
        // 401 handler clears session automatically; keep guest mode if backend is offline
      })
  }, [loadUserWorkspace])

  useEffect(() => {
    saveStoredHighlights(highlights)
  }, [highlights])

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false)
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setCurrentPage('Discover Papers')
        const input = document.querySelector('.global-search input')
        if (input) input.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const handleAuthSuccess = (user, message) => {
    setAuthUser(user)
    showToast(message || 'Signed in successfully.')
    loadUserWorkspace()
  }

  const handleLogout = () => {
    logoutUser()
    setAuthUser(null)
    clearUserWorkspace()
    showToast('Signed out. User data cleared from memory.')
  }

  const requireAuth = () => {
    if (authUser) return true
    setAuthModalMode('login')
    showToast('Please sign in to save and sync your research data.')
    return false
  }

  // Save extracted PDF / paper metadata to Supabase
  const handleSavePaperToSupabase = async (paperPayload) => {
    if (!requireAuth()) return null
    const response = await createPaper(paperPayload)
    const created = response?.paper
    if (created) {
      setUserPapers(prev => [created, ...prev.filter(p => p.id !== created.id)])
      const [trendsRes, graphRes] = await Promise.all([
        fetchResearchTrends().catch(() => null),
        fetchKnowledgeGraph().catch(() => null),
      ])
      if (trendsRes) setResearchTrends(trendsRes)
      if (graphRes) setKnowledgeGraph(graphRes)
      logActivity('Saved paper', created.title, created.title)
      setRecentActivities(getRecentActivity())
    }
    return created
  }

  const handleDeleteUserPaper = async (paperId) => {
    if (!requireAuth()) return
    await deleteUserPaper(paperId)
    setUserPapers(prev => prev.filter(p => p.id !== paperId))
    setNotes(prev => prev.filter(n => n.paper_id !== paperId))
    const [trendsRes, graphRes] = await Promise.all([
      fetchResearchTrends().catch(() => null),
      fetchKnowledgeGraph().catch(() => null),
    ])
    if (trendsRes) setResearchTrends(trendsRes)
    if (graphRes) setKnowledgeGraph(graphRes)
    showToast('Removed paper from Supabase library.')
  }

  const handleExportLibraryCsv = async () => {
    if (!requireAuth()) return
    const csv = await exportPapersCsvFromBackend()
    downloadFile(csv, `researchlens-papers-${Date.now()}.csv`, 'text/csv')
    showToast('Exported papers CSV from backend.')
  }

  const handleRecordExtractedPdf = (uploadRecord) => {
    setSessionUploads(prev => [uploadRecord, ...prev.filter(u => u.id !== uploadRecord.id)])
    logActivity('Extracted PDF', `${uploadRecord.total_pages} pages`, uploadRecord.metadata?.title || uploadRecord.filename)
    setRecentActivities(getRecentActivity())
  }

  // Save Gemini analysis to Supabase
  const handlePersistAnalysis = async (analysis, paperId = null) => {
    if (!authUser) return null
    const res = await saveAnalysisRecord(analysis, paperId)
    const saved = res?.analysis
    if (saved) {
      setAnalysisHistory(prev => [saved, ...prev.filter(a => a.id !== saved.id)])
      logActivity('Saved AI analysis', saved.research_title || 'Gemini Analysis', saved.research_title)
      setRecentActivities(getRecentActivity())
    }
    return saved
  }

  const handleDeleteAnalysis = async (analysisId) => {
    if (!requireAuth()) return
    await deleteAnalysisRecord(analysisId)
    setAnalysisHistory(prev => prev.filter(a => a.id !== analysisId))
    showToast('Deleted analysis record from Supabase.')
  }

  // Collections
  const handleCreateCollection = async (name, description = '') => {
    if (!requireAuth()) return null
    const res = await createCollection(name, description)
    if (res?.collection) {
      setCollections(prev => [res.collection, ...prev])
      showToast(`Created collection "${res.collection.collection_name}".`)
      return res.collection
    }
    return null
  }

  const handleAddPaperToCollection = async (collectionId, paperId) => {
    if (!requireAuth()) return null
    const res = await addPaperToCollection(collectionId, paperId)
    showToast('Added paper to collection.')
    return res
  }

  const handleRemovePaperFromCollection = async (collectionId, paperId) => {
    if (!requireAuth()) return
    await removePaperFromCollection(collectionId, paperId)
    showToast('Removed paper from collection.')
  }

  // Notes
  const handleCreateNote = async ({ paperId, noteTitle, noteContent }) => {
    if (!requireAuth()) return null
    const res = await createNote({ paperId, noteTitle, noteContent })
    if (res?.note) {
      setNotes(prev => [res.note, ...prev])
      logActivity('Created note', noteTitle, noteTitle)
      setRecentActivities(getRecentActivity())
      showToast(`Saved note "${noteTitle}".`)
      return res.note
    }
    return null
  }

  const handleDeleteNote = async (noteId) => {
    if (!requireAuth()) return
    await deleteNote(noteId)
    setNotes(prev => prev.filter(n => n.id !== noteId))
    showToast('Deleted note from Supabase.')
  }

  // Comparisons
  const handleSaveComparison = async (payload) => {
    if (!requireAuth()) return null
    const res = await createComparison(payload)
    if (res?.comparison) {
      setComparisons(prev => [res.comparison, ...prev])
      showToast('Comparison saved to Supabase.')
      return res.comparison
    }
    return null
  }

  const handleDeleteComparison = async (comparisonId) => {
    if (!requireAuth()) return
    await deleteComparison(comparisonId)
    setComparisons(prev => prev.filter(c => c.id !== comparisonId))
    showToast('Comparison deleted.')
  }

  // Relationships & Graph
  const handleCreateRelationship = async (payload) => {
    if (!requireAuth()) return null
    const res = await createRelationship(payload)
    if (res?.relationship) {
      setRelationships(prev => [res.relationship, ...prev])
      const graphRes = await fetchKnowledgeGraph().catch(() => null)
      if (graphRes) setKnowledgeGraph(graphRes)
      showToast('Relationship saved to knowledge graph.')
      return res.relationship
    }
    return null
  }

  // Highlights (browser-only local state)
  const handleSaveHighlight = (hl) => {
    setHighlights(prev => [hl, ...prev.filter(h => h.id !== hl.id)])
  }

  const handleDeleteHighlight = (hlId) => {
    setHighlights(prev => prev.filter(h => h.id !== hlId))
    showToast('Highlight deleted.')
  }

  // Open paper/upload in AI Paper Analysis
  const handleOpenPaper = (paper) => {
    setActivePaper(paper)
    setActiveUpload(null)
    setCurrentPage('AI Paper Analysis')
  }

  const handleOpenUpload = (upload) => {
    setActiveUpload(upload)
    setActivePaper(null)
    setCurrentPage('AI Paper Analysis')
  }

  const badgeCounts = useMemo(() => ({
    libraryCount: userPapers.length,
    savedCount: userPapers.length,
    notesCount: notes.length,
  }), [userPapers.length, notes.length])

  return (
    <div className="app-shell">
      <Sidebar
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        counts={badgeCounts}
        authUser={authUser}
        onOpenAuth={(mode = 'login') => setAuthModalMode(mode)}
        onLogout={handleLogout}
      />

      <main className="main-area">
        <Topbar
          currentPage={currentPage}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenMobile={() => setMobileMenuOpen(true)}
          onToast={showToast}
          onNavigate={setCurrentPage}
          authUser={authUser}
          onOpenAuth={(mode = 'login') => setAuthModalMode(mode)}
          onLogout={handleLogout}
        />

        <div className="content">
          {syncError && authUser && (
            <div className="status-banner error" role="alert" style={{ marginBottom: 14 }}>
              <span>Backend sync issue: {syncError}</span>
              <button className="btn secondary small-btn" onClick={loadUserWorkspace} style={{ marginLeft: 'auto' }}>
                Retry Sync
              </button>
            </div>
          )}

          {currentPage === 'Dashboard' && (
            <Dashboard
              authUser={authUser}
              userPapers={userPapers}
              analysisHistory={analysisHistory}
              comparisons={comparisons}
              researchTrends={researchTrends}
              samplePapers={samplePapers}
              recentActivities={recentActivities}
              syncLoading={syncLoading}
              onNavigate={setCurrentPage}
              onOpenAuth={() => setAuthModalMode('login')}
              onOpenPaper={handleOpenPaper}
              onOpenUpload={handleOpenUpload}
            />
          )}

          {currentPage === 'Discover Papers' && (
            <DiscoverPapers
              samplePapers={samplePapers}
              databasePapers={databasePapers}
              userPapers={userPapers}
              authUser={authUser}
              initialQuery={searchQuery}
              onSavePaper={handleSavePaperToSupabase}
              onOpenPaper={handleOpenPaper}
              onToast={showToast}
            />
          )}

          {currentPage === 'Upload Papers' && (
            <UploadPapers
              authUser={authUser}
              sessionUploads={sessionUploads}
              userPapers={userPapers}
              onExtracted={handleRecordExtractedPdf}
              onSavePaper={handleSavePaperToSupabase}
              onPersistAnalysis={handlePersistAnalysis}
              onOpenAnalysis={handleOpenUpload}
              onOpenAuth={() => setAuthModalMode('login')}
              onToast={showToast}
            />
          )}

          {currentPage === 'My Library' && (
            <MyLibrary
              authUser={authUser}
              userPapers={userPapers}
              collections={collections}
              onDeletePaper={handleDeleteUserPaper}
              onCreateCollection={handleCreateCollection}
              onAddPaperToCollection={handleAddPaperToCollection}
              onRemovePaperFromCollection={handleRemovePaperFromCollection}
              onExportCsv={handleExportLibraryCsv}
              onOpenPaper={handleOpenPaper}
              onOpenAuth={() => setAuthModalMode('login')}
              onToast={showToast}
              onNavigate={setCurrentPage}
            />
          )}

          {currentPage === 'Saved Papers' && (
            <SavedPapers
              authUser={authUser}
              userPapers={userPapers}
              onDeletePaper={handleDeleteUserPaper}
              onExportCsv={handleExportLibraryCsv}
              onOpenPaper={handleOpenPaper}
              onOpenAuth={() => setAuthModalMode('login')}
              onToast={showToast}
              onNavigate={setCurrentPage}
            />
          )}

          {currentPage === 'AI Paper Analysis' && (
            <PaperAnalysis
              authUser={authUser}
              userPapers={userPapers}
              sessionUploads={sessionUploads}
              analysisHistory={analysisHistory}
              samplePapers={samplePapers}
              activePaper={activePaper}
              uploadedPaper={activeUpload}
              onSavePaper={handleSavePaperToSupabase}
              onPersistAnalysis={handlePersistAnalysis}
              onDeleteAnalysis={handleDeleteAnalysis}
              onOpenAuth={() => setAuthModalMode('login')}
              onToast={showToast}
              onNavigate={setCurrentPage}
            />
          )}

          {currentPage === 'Research Assistant' && (
            <ResearchAssistant
              userPapers={userPapers}
              analysisHistory={analysisHistory}
              onNavigate={setCurrentPage}
            />
          )}

          {currentPage === 'Research Gap Finder' && (
            <GapFinder
              userPapers={userPapers}
              analysisHistory={analysisHistory}
              onNavigate={setCurrentPage}
            />
          )}

          {currentPage === 'Reproducibility Checker' && (
            <ReproducibilityChecker
              userPapers={userPapers}
              analysisHistory={analysisHistory}
              samplePapers={samplePapers}
              activePaper={activePaper}
              onNavigate={setCurrentPage}
              onToast={showToast}
            />
          )}

          {currentPage === 'Compare Papers' && (
            <ComparePapers
              authUser={authUser}
              userPapers={userPapers}
              analysisHistory={analysisHistory}
              savedComparisons={comparisons}
              onSaveComparison={handleSaveComparison}
              onDeleteComparison={handleDeleteComparison}
              onOpenAuth={() => setAuthModalMode('login')}
              onToast={showToast}
            />
          )}

          {currentPage === 'Knowledge Graph' && (
            <KnowledgeGraph
              authUser={authUser}
              userPapers={userPapers}
              relationships={relationships}
              graphData={knowledgeGraph}
              onCreateRelationship={handleCreateRelationship}
              onOpenAuth={() => setAuthModalMode('login')}
              onNavigate={setCurrentPage}
              onToast={showToast}
            />
          )}

          {currentPage === 'Citation Network' && (
            <CitationNetwork
              userPapers={userPapers}
              onToast={showToast}
            />
          )}

          {currentPage === 'Literature Review' && (
            <LiteratureReview
              userPapers={userPapers}
              analysisHistory={analysisHistory}
              onNavigate={setCurrentPage}
            />
          )}

          {currentPage === 'Research Timeline' && (
            <ResearchTimeline
              papers={samplePapers}
              onOpenPaper={handleOpenPaper}
              onToast={showToast}
            />
          )}

          {currentPage === 'Research Notes' && (
            <ResearchNotes
              authUser={authUser}
              notes={notes}
              highlights={highlights}
              userPapers={userPapers}
              onCreateNote={handleCreateNote}
              onDeleteNote={handleDeleteNote}
              onSaveHighlight={handleSaveHighlight}
              onDeleteHighlight={handleDeleteHighlight}
              onOpenAuth={() => setAuthModalMode('login')}
              onToast={showToast}
              onOpenPaper={handleOpenPaper}
            />
          )}

          {currentPage === 'Settings' && (
            <Settings
              authUser={authUser}
              onOpenAuth={() => setAuthModalMode('login')}
              onLogout={handleLogout}
              onToast={showToast}
            />
          )}

          <footer className="footer">
            <span>© 2025 ResearchLens • Academic Intelligence Platform</span>
            <span>Empirical Rigor & Scientific Reproducibility <span className="footer-heart">✦</span></span>
            <span>FastAPI · PyMuPDF · Gemini · Supabase</span>
          </footer>
        </div>
      </main>

      {authModalMode && (
        <AuthModal
          initialMode={authModalMode}
          onClose={() => setAuthModalMode(null)}
          onAuthSuccess={handleAuthSuccess}
        />
      )}

      {toastMessage && (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={16} />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  )
}
