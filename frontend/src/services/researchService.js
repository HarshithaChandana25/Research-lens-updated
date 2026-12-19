/**
 * ResearchLens Backend Resource Service
 * Connects papers, discovery, citations, saved papers, collections, notes,
 * comparisons, relationships, knowledge graph, trends, gaps, lit review, and assistant.
 */

import { requestJson, requestText } from './api'

// --- Papers & Library ---

export async function createPaper(paper) {
  return requestJson('/api/papers/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(paper),
  })
}

export async function fetchUserPapers() {
  return requestJson('/api/papers/', { method: 'GET' })
}

export async function fetchPaperById(paperId) {
  return requestJson(`/api/papers/${encodeURIComponent(paperId)}`, { method: 'GET' })
}

export async function deleteUserPaper(paperId) {
  return requestJson(`/api/papers/${encodeURIComponent(paperId)}`, { method: 'DELETE' })
}

export async function fetchSavedPapers() {
  return requestJson('/api/papers/saved', { method: 'GET' })
}

export async function bookmarkPaper(paperId) {
  return requestJson(`/api/papers/${encodeURIComponent(paperId)}/save`, { method: 'POST' })
}

export async function unbookmarkPaper(paperId) {
  return requestJson(`/api/papers/${encodeURIComponent(paperId)}/save`, { method: 'DELETE' })
}

export async function checkDuplicatePaper(title, doi = null) {
  return requestJson('/api/papers/check-duplicate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, doi }),
  })
}

export async function exportPapersCsvFromBackend() {
  return requestText('/api/papers/export/csv', { method: 'GET' })
}

export async function fetchDiscoverPapers() {
  return requestJson('/api/papers/discover', { method: 'GET' })
}

export async function searchAcademicPapers({
  query,
  limit = 12,
  source = 'all',
  yearFrom = null,
  yearTo = null,
  author = null,
  signal = null,
}) {
  const params = new URLSearchParams({
    q: query,
    limit: String(limit),
    source,
  })
  if (yearFrom) params.set('year_from', String(yearFrom))
  if (yearTo) params.set('year_to', String(yearTo))
  if (author && author.trim()) params.set('author', author.trim())

  return requestJson(
    `/api/papers/discover/search?${params.toString()}`,
    { method: 'GET', auth: false, signal },
    25000,
    'Academic search timed out.',
  )
}

export async function fetchUserPaperCitations(paperId) {
  return requestJson(
    `/api/papers/${encodeURIComponent(paperId)}/citations`,
    { method: 'GET' },
    25000,
    'Citation lookup timed out.',
  )
}

export async function lookupCitationsByMetadata({ title = '', doi = null }) {
  const params = new URLSearchParams()
  if (title) params.set('title', title)
  if (doi) params.set('doi', doi)
  return requestJson(
    `/api/papers/citations/lookup?${params.toString()}`,
    { method: 'GET', auth: false },
    25000,
    'Citation lookup timed out.',
  )
}

// --- Collections ---

export async function fetchCollections() {
  return requestJson('/api/collections/', { method: 'GET' })
}

export async function createCollection(collectionName, description = '') {
  return requestJson('/api/collections/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      collection_name: collectionName,
      description,
    }),
  })
}

export async function updateCollection(collectionId, { collectionName, description }) {
  const body = {}
  if (collectionName !== undefined) body.collection_name = collectionName
  if (description !== undefined) body.description = description
  return requestJson(`/api/collections/${encodeURIComponent(collectionId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export async function deleteCollection(collectionId) {
  return requestJson(`/api/collections/${encodeURIComponent(collectionId)}`, {
    method: 'DELETE',
  })
}

export async function fetchCollectionPapers(collectionId) {
  return requestJson(`/api/collections/${encodeURIComponent(collectionId)}/papers`, {
    method: 'GET',
  })
}

export async function addPaperToCollection(collectionId, paperId) {
  return requestJson(`/api/collections/${encodeURIComponent(collectionId)}/papers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paper_id: paperId }),
  })
}

export async function removePaperFromCollection(collectionId, paperId) {
  return requestJson(
    `/api/collections/${encodeURIComponent(collectionId)}/papers/${encodeURIComponent(paperId)}`,
    { method: 'DELETE' },
  )
}

// --- Notes ---

export async function fetchNotes(paperId = null) {
  const query = paperId ? `?paper_id=${encodeURIComponent(paperId)}` : ''
  return requestJson(`/api/notes/${query}`, { method: 'GET' })
}

export async function createNote({ paperId, noteTitle, noteContent }) {
  return requestJson('/api/notes/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      paper_id: paperId,
      note_title: noteTitle,
      note_content: noteContent,
    }),
  })
}

export async function updateNote(noteId, { noteTitle, noteContent }) {
  const body = {}
  if (noteTitle !== undefined) body.note_title = noteTitle
  if (noteContent !== undefined) body.note_content = noteContent
  return requestJson(`/api/notes/${encodeURIComponent(noteId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export async function deleteNote(noteId) {
  return requestJson(`/api/notes/${encodeURIComponent(noteId)}`, { method: 'DELETE' })
}

// --- Comparisons ---

export async function fetchComparisons() {
  return requestJson('/api/comparisons/', { method: 'GET' })
}

export async function createComparison(payload) {
  return requestJson('/api/comparisons/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export async function deleteComparison(comparisonId) {
  return requestJson(`/api/comparisons/${encodeURIComponent(comparisonId)}`, {
    method: 'DELETE',
  })
}

export async function analyzeComparisonWithAI(paperIds) {
  return requestJson(
    '/api/comparisons/analyze',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paper_ids: paperIds }),
    },
    120000,
    'AI comparison timed out.',
  )
}

// --- Relationships & Knowledge Graph ---

export async function fetchRelationships() {
  return requestJson('/api/relationships/', { method: 'GET' })
}

export async function createRelationship(payload) {
  return requestJson('/api/relationships/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export async function deleteRelationship(relationshipId) {
  return requestJson(`/api/relationships/${encodeURIComponent(relationshipId)}`, {
    method: 'DELETE',
  })
}

export async function fetchKnowledgeGraph() {
  return requestJson('/api/relationships/graph', { method: 'GET' })
}

// --- Research Trends ---

export async function fetchResearchTrends() {
  return requestJson('/api/trends/', { method: 'GET' })
}

// --- AI Research Intelligence (Gaps, Lit Review, Assistant) ---

export async function analyzeResearchGaps(paperIds = null) {
  return requestJson(
    '/api/gaps',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paper_ids: paperIds }),
    },
    120000,
    'Research gap analysis timed out.',
  )
}

export async function generateLiteratureReview({ paperIds, topic = '', style = 'thematic' }) {
  return requestJson(
    '/api/literature-review',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paper_ids: paperIds, topic, style }),
    },
    150000,
    'Literature review generation timed out.',
  )
}

export async function askResearchAssistant({
  question,
  paperIds = null,
  sessionPapers = [],
  history = [],
}) {
  return requestJson(
    '/api/assistant/chat',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        paper_ids: paperIds,
        session_papers: sessionPapers,
        history,
      }),
    },
    120000,
    'Research Assistant timed out.',
  )
}
