/**
 * ResearchLens Backend Resource Service
 * Connects papers, saved papers, collections, notes, comparisons,
 * relationships, knowledge graph, and research trends to FastAPI + Supabase.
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

export async function fetchKnowledgeGraph() {
  return requestJson('/api/relationships/graph', { method: 'GET' })
}

// --- Research Trends ---

export async function fetchResearchTrends() {
  return requestJson('/api/trends/', { method: 'GET' })
}

export async function fetchDiscoverPapers() {
  return requestJson('/api/papers/discover', {
    method: 'GET',
  })
}
