/**
 * ResearchLens AI Analysis Service
 * Connects Gemini AI analysis (/api/analysis/) and Supabase analysis CRUD (/api/analyses/).
 */

import { requestJson } from './api'

/**
 * Exact section keys returned by backend/analysis_models.py normalize_analysis().
 */
export const ANALYSIS_SECTIONS = [
  { key: 'abstract', label: 'Abstract Summary', icon: 'FileText' },
  { key: 'research_problem', label: 'Research Problem', icon: 'AlertCircle' },
  { key: 'research_objectives', label: 'Research Objectives', icon: 'Target' },
  { key: 'methodology', label: 'Proposed Methodology', icon: 'Cpu' },
  { key: 'dataset', label: 'Dataset Information', icon: 'Database' },
  { key: 'algorithms_models', label: 'Algorithms and Models', icon: 'Layers' },
  { key: 'experimental_setup', label: 'Experimental Setup', icon: 'Sliders' },
  { key: 'evaluation_metrics', label: 'Evaluation Metrics', icon: 'BarChart2' },
  { key: 'results_findings', label: 'Results and Findings', icon: 'Award' },
  { key: 'limitations', label: 'Limitations', icon: 'ShieldAlert' },
  { key: 'future_scope', label: 'Future Scope', icon: 'Compass' },
  { key: 'paper_summary', label: 'Paper Summary', icon: 'BookOpen' },
]

/**
 * Canonical 10 checklist items enforced by backend/analysis_models.py CHECKLIST_ITEMS.
 */
export const REPRODUCIBILITY_DIMENSIONS = [
  'Dataset availability',
  'Dataset description',
  'Source code availability',
  'Algorithm details',
  'Hyperparameters',
  'Experimental setup',
  'Hardware/software details',
  'Evaluation metrics',
  'Random seed or reproducibility settings',
  'Statistical significance or repeated experiments',
]

/**
 * Request Gemini analysis from FastAPI backend (/api/analysis/).
 */
export async function requestPaperAnalysis(paperText, pages = []) {
  if (!paperText || !paperText.trim()) {
    throw new Error('Paper text cannot be empty.')
  }

  const payload = {
    paper_text: paperText,
    pages: Array.isArray(pages) && pages.length
      ? pages.map(p => ({ page_number: p.page_number, text: p.text }))
      : null,
  }

  return requestJson(
    '/api/analysis/',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      auth: false,
    },
    300000,
    'AI analysis took longer than 5 minutes. The backend may still be processing.',
  )
}

/**
 * Save a completed Gemini analysis to Supabase via FastAPI (/api/analyses/).
 */
export async function saveAnalysisRecord(analysis, paperId = null) {
  if (!analysis || typeof analysis !== 'object') {
    throw new Error('Analysis payload is required.')
  }

  const payload = {
    paper_id: paperId || null,
    research_title: analysis.research_title || 'Unable to Assess',
    authors: Array.isArray(analysis.authors) ? analysis.authors : [],
    abstract: analysis.abstract || 'Unable to Assess',
    research_problem: analysis.research_problem || 'Unable to Assess',
    research_objectives: analysis.research_objectives || 'Unable to Assess',
    methodology: analysis.methodology || 'Unable to Assess',
    algorithms_models: analysis.algorithms_models || 'Unable to Assess',
    dataset: analysis.dataset || 'Unable to Assess',
    experimental_setup: analysis.experimental_setup || 'Unable to Assess',
    evaluation_metrics: analysis.evaluation_metrics || 'Unable to Assess',
    results_findings: analysis.results_findings || 'Unable to Assess',
    limitations: analysis.limitations || 'Unable to Assess',
    future_scope: analysis.future_scope || 'Unable to Assess',
    paper_summary: analysis.paper_summary || 'Unable to Assess',
    reproducibility_checklist: Array.isArray(analysis.reproducibility_checklist)
      ? analysis.reproducibility_checklist
      : [],
    reporting_completeness: analysis.reporting_completeness || {},
    processing_coverage: analysis.processing_coverage || {},
  }

  return requestJson('/api/analyses/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export async function fetchAnalysisHistory(paperId = null) {
  const query = paperId ? `?paper_id=${encodeURIComponent(paperId)}` : ''
  return requestJson(`/api/analyses/${query}`, { method: 'GET' })
}

export async function fetchAnalysisById(analysisId) {
  return requestJson(`/api/analyses/${encodeURIComponent(analysisId)}`, { method: 'GET' })
}

export async function updateAnalysisRecord(analysisId, updates) {
  return requestJson(`/api/analyses/${encodeURIComponent(analysisId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  })
}

export async function deleteAnalysisRecord(analysisId) {
  return requestJson(`/api/analyses/${encodeURIComponent(analysisId)}`, {
    method: 'DELETE',
  })
}
