import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense, lazy } from 'react'
import './App.css'

// Layout & Eager First-Paint Dashboard
import Sidebar from './components/layout/Sidebar'
import Topbar from './components/layout/Topbar'
import AuthModal from './components/AuthModal'
import Dashboard from './pages/Dashboard'

// Lazy-loaded pages for fast initial bundle & <1s navigation
const DiscoverPapers = lazy(() => import('./pages/DiscoverPapers'))
const UploadPapers = lazy(() => import('./pages/UploadPapers'))
const MyLibrary = lazy(() => import('./pages/MyLibrary'))
const SavedPapers = lazy(() => import('./pages/SavedPapers'))
const PaperAnalysis = lazy(() => import('./pages/PaperAnalysis'))
const ResearchAssistant = lazy(() => import('./pages/ResearchAssistant'))
const GapFinder = lazy(() => import('./pages/GapFinder'))
const ReproducibilityChecker = lazy(() => import('./pages/ReproducibilityChecker'))
const ComparePapers = lazy(() => import('./pages/ComparePapers'))
const KnowledgeGraph = lazy(() => import('./pages/KnowledgeGraph'))
const CitationNetwork = lazy(() => import('./pages/CitationNetwork'))
const LiteratureReview = lazy(() => import('./pages/LiteratureReview'))
const ResearchTimeline = lazy(() => import('./pages/ResearchTimeline'))
const ResearchNotes = lazy(() => import('./pages/ResearchNotes'))
const Settings = lazy(() => import('./pages/Settings'))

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
  bookmarkPaper,
  unbookmarkPaper,
  deleteUserPaper,
  fetchCollections,
  createCollection,
  updateCollection,
  deleteCollection,
  addPaperToCollection,
  removePaperFromCollection,
  fetchNotes,
  createNote,
  updateNote,
  deleteNote,
  fetchComparisons,
  createComparison,
  deleteComparison,
  fetchRelationships,
  createRelationship,
  deleteRelationship,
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

import { CheckCircle2, LoaderCircle } from 'lucide-react'

function PageFallback() {
  return (
    <div className="empty-panel" style={{ minHeight: 240 }}>
      <LoaderCircle size={26} className="spin" />
      <p style={{ marginTop: 10 }}>Loading workspace view...</p>
    </div>
  )
}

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
  const [sessionUploads, setSessionUploads] = useState([])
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

  const refreshDerivedViews = useCallback(() => {
    Promise.all([
      fetchResearchTrends().catch(() => null),
      fetchKnowledgeGraph().catch(() => null),
    ]).then(([trendsRes, graphRes]) => {
      if (trendsRes) setResearchTrends(trendsRes)
      if (graphRes) setKnowledgeGraph(graphRes)
    })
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

  useEffect(() => {
    registerUnauthorizedHandler((message) => {
      setAuthUser(null)
      clearUserWorkspace()
      showToast(message || 'Session expired. Please sign in again.')
    })
    return () => registerUnauthorizedHandler(null)
  }, [clearUserWorkspace, showToast])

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

  const handleSavePaperToSupabase = async (paperPayload) => {
    if (!requireAuth()) return null
    const response = await createPaper(paperPayload)
    const created = response?.paper
    if (created) {
      setUserPapers(prev => [created, ...prev.filter(p => p.id !== created.id)])
      refreshDerivedViews()
      logActivity('Saved paper', created.title, created.title)
      setRecentActivities(getRecentActivity())
    }
    return created
  }

  const handleBookmarkPaper = async (paperId) => {
    if (!requireAuth()) return null
    const res = await bookmarkPaper(paperId)
    const catalogPaper = databasePapers.find(p => p.id === paperId)
    if (catalogPaper) {
      setUserPapers(prev => [
        { ...catalogPaper, saved_at: res?.saved_paper?.saved_at || new Date().toISOString() },
        ...prev.filter(p => p.id !== paperId),
      ])
    } else {
      fetchUserPapers().then(r => setUserPapers(r?.papers || [])).catch(() => {})
    }
    refreshDerivedViews()
    return res
  }

  const handleUnbookmarkPaper = async (paperId) => {
    if (!requireAuth()) return
    const previous = userPapers
    setUserPapers(prev => prev.filter(p => p.id !== paperId))
    try {
      await unbookmarkPaper(paperId)
      refreshDerivedViews()
      showToast('Removed bookmark from Saved Papers.')
    } catch (err) {
      setUserPapers(previous)
      throw err
    }
  }

  const handleDeleteUserPaper = async (paperId) => {
    if (!requireAuth()) return
    const prevPapers = userPapers
    const prevNotes = notes
    setUserPapers(prev => prev.filter(p => p.id !== paperId))
    setNotes(prev => prev.filter(n => n.paper_id !== paperId))
    try {
      await deleteUserPaper(paperId)
      refreshDerivedViews()
      showToast('Removed paper from Supabase library.')
    } catch (err) {
      setUserPapers(prevPapers)
      setNotes(prevNotes)
      throw err
    }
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

  const handlePersistAnalysis = async (analysis, paperId = null) => {
    if (!authUser) return null
    const res = await saveAnalysisRecord(analysis, paperId)
    const saved = res?.analysis
    if (saved) {
      setAnalysisHistory(prev => [saved, ...prev.filter(a => a.id !== saved.id)])
      refreshDerivedViews()
      logActivity('Saved AI analysis', saved.research_title || 'Gemini Analysis', saved.research_title)
      setRecentActivities(getRecentActivity())
    }
    return saved
  }

  const handleDeleteAnalysis = async (analysisId) => {
    if (!requireAuth()) return
    const previous = analysisHistory
    setAnalysisHistory(prev => prev.filter(a => a.id !== analysisId))
    try {
      await deleteAnalysisRecord(analysisId)
      refreshDerivedViews()
      showToast('Deleted analysis record from Supabase.')
    } catch (err) {
      setAnalysisHistory(previous)
      throw err
    }
  }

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

  const handleUpdateCollection = async (collectionId, updates) => {
    if (!requireAuth()) return null
    const res = await updateCollection(collectionId, updates)
    if (res?.collection) {
      setCollections(prev => prev.map(c => (c.id === collectionId ? res.collection : c)))
      showToast(`Updated collection "${res.collection.collection_name}".`)
      return res.collection
    }
    return null
  }

  const handleDeleteCollection = async (collectionId) => {
    if (!requireAuth()) return
    const previous = collections
    setCollections(prev => prev.filter(c => c.id !== collectionId))
    try {
      await deleteCollection(collectionId)
      showToast('Deleted collection.')
    } catch (err) {
      setCollections(previous)
      throw err
    }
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

  const handleUpdateNote = async (noteId, updates) => {
    if (!requireAuth()) return null
    const res = await updateNote(noteId, updates)
    if (res?.note) {
      setNotes(prev => prev.map(n => (n.id === noteId ? res.note : n)))
      showToast('Updated research note.')
      return res.note
    }
    return null
  }

  const handleDeleteNote = async (noteId) => {
    if (!requireAuth()) return
    const previous = notes
    setNotes(prev => prev.filter(n => n.id !== noteId))
    try {
      await deleteNote(noteId)
      showToast('Deleted note from Supabase.')
    } catch (err) {
      setNotes(previous)
      throw err
    }
  }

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
    const previous = comparisons
    setComparisons(prev => prev.filter(c => c.id !== comparisonId))
    try {
      await deleteComparison(comparisonId)
      showToast('Comparison deleted.')
    } catch (err) {
      setComparisons(previous)
      throw err
    }
  }

  const handleCreateRelationship = async (payload) => {
    if (!requireAuth()) return null
    const res = await createRelationship(payload)
    if (res?.relationship) {
      setRelationships(prev => [res.relationship, ...prev])
      refreshDerivedViews()
      showToast('Relationship saved to knowledge graph.')
      return res.relationship
    }
    return null
  }

  const handleDeleteRelationship = async (relationshipId) => {
    if (!requireAuth()) return
    const previous = relationships
    setRelationships(prev => prev.filter(r => r.id !== relationshipId))
    try {
      await deleteRelationship(relationshipId)
      refreshDerivedViews()
      showToast('Relationship removed from knowledge graph.')
    } catch (err) {
      setRelationships(previous)
      throw err
    }
  }

  const handleSaveHighlight = (hl) => {
    setHighlights(prev => [hl, ...prev.filter(h => h.id !== hl.id)])
  }

  const handleDeleteHighlight = (hlId) => {
    setHighlights(prev => prev.filter(h => h.id !== hlId))
    showToast('Highlight deleted.')
  }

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
              collections={collections}
              comparisons={comparisons}
              researchTrends={researchTrends}
              recentActivities={recentActivities}
              syncLoading={syncLoading}
              onNavigate={setCurrentPage}
              onOpenAuth={() => setAuthModalMode('login')}
              onOpenPaper={handleOpenPaper}
            />
          )}

          <Suspense fallback={<PageFallback />}>
            {currentPage === 'Discover Papers' && (
              <DiscoverPapers
                samplePapers={samplePapers}
                databasePapers={databasePapers}
                userPapers={userPapers}
                authUser={authUser}
                initialQuery={searchQuery}
                onSavePaper={handleSavePaperToSupabase}
                onBookmarkPaper={handleBookmarkPaper}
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
                analysisHistory={analysisHistory}
                collections={collections}
                onDeletePaper={handleDeleteUserPaper}
                onCreateCollection={handleCreateCollection}
                onUpdateCollection={handleUpdateCollection}
                onDeleteCollection={handleDeleteCollection}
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
                analysisHistory={analysisHistory}
                onUnbookmarkPaper={handleUnbookmarkPaper}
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
                authUser={authUser}
                userPapers={userPapers}
                analysisHistory={analysisHistory}
                sessionUploads={sessionUploads}
                onOpenAuth={() => setAuthModalMode('login')}
                onNavigate={setCurrentPage}
              />
            )}

            {currentPage === 'Research Gap Finder' && (
              <GapFinder
                authUser={authUser}
                userPapers={userPapers}
                analysisHistory={analysisHistory}
                onOpenAuth={() => setAuthModalMode('login')}
                onNavigate={setCurrentPage}
                onToast={showToast}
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
                onDeleteRelationship={handleDeleteRelationship}
                onOpenPaper={handleOpenPaper}
                onOpenAuth={() => setAuthModalMode('login')}
                onNavigate={setCurrentPage}
                onToast={showToast}
              />
            )}

            {currentPage === 'Citation Network' && (
              <CitationNetwork
                authUser={authUser}
                userPapers={userPapers}
                onToast={showToast}
              />
            )}

            {currentPage === 'Literature Review' && (
              <LiteratureReview
                authUser={authUser}
                userPapers={userPapers}
                analysisHistory={analysisHistory}
                onOpenAuth={() => setAuthModalMode('login')}
                onNavigate={setCurrentPage}
                onToast={showToast}
              />
            )}

            {currentPage === 'Research Timeline' && (
              <ResearchTimeline
                authUser={authUser}
                userPapers={userPapers}
                analysisHistory={analysisHistory}
                onOpenPaper={handleOpenPaper}
                onOpenAuth={() => setAuthModalMode('login')}
                onNavigate={setCurrentPage}
              />
            )}

            {currentPage === 'Research Notes' && (
              <ResearchNotes
                authUser={authUser}
                notes={notes}
                highlights={highlights}
                userPapers={userPapers}
                onCreateNote={handleCreateNote}
                onUpdateNote={handleUpdateNote}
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
                onUserUpdated={(updated) => setAuthUser(updated)}
                onToast={showToast}
              />
            )}
          </Suspense>

          <footer className="footer">
            <span>© 2025 ResearchLens • Academic Intelligence Platform</span>
            <span>Empirical Rigor &amp; Scientific Reproducibility <span className="footer-heart">✦</span></span>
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
