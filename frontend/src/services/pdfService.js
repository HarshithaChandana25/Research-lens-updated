/**
 * ResearchLens PDF Service
 * Handles client-side PDF validation and multipart upload with progress to FastAPI (/api/pdf/upload).
 */

import { uploadFormWithProgress } from './api'

export const MAX_PDF_SIZE_BYTES = 15 * 1024 * 1024 // 15 MB

/**
 * Validate PDF file in browser before sending to server.
 */
export async function validatePdfFile(file) {
  if (!file) {
    return { valid: false, error: 'No file selected.' }
  }

  if (!file.name.toLowerCase().endsWith('.pdf')) {
    return { valid: false, error: 'Only PDF documents (.pdf) are supported.' }
  }

  if (file.size === 0) {
    return { valid: false, error: 'The selected PDF is 0 bytes (empty file).' }
  }

  if (file.size > MAX_PDF_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the 15 MB maximum limit.`,
    }
  }

  try {
    const header = await file.slice(0, 5).arrayBuffer()
    const signature = new TextDecoder().decode(header)
    if (signature !== '%PDF-') {
      return {
        valid: false,
        error: 'Invalid file signature: This does not appear to be a standard PDF document.',
      }
    }
  } catch {
    return { valid: false, error: 'Unable to read the file stream from disk.' }
  }

  return { valid: true }
}

/**
 * Upload and extract text via FastAPI backend (PyMuPDF) with progress reporting.
 */
export async function uploadPdfForExtraction(file, onProgress = null) {
  const validation = await validatePdfFile(file)
  if (!validation.valid) {
    throw new Error(validation.error)
  }

  const formData = new FormData()
  formData.append('file', file)

  const result = await uploadFormWithProgress(
    '/api/pdf/upload',
    formData,
    onProgress,
    90000,
    'PDF extraction timed out after 90 seconds.',
  )

  if (typeof result?.full_text !== 'string' || !Array.isArray(result.pages)) {
    throw new Error('The PDF upload response must include full_text and pages.')
  }

  return {
    success: true,
    filename: result.filename || file.name,
    clientFilename: file.name,
    fileSize: file.size,
    total_pages: result.total_pages ?? result.pages.length,
    metadata: result.metadata || {},
    full_text: result.full_text,
    pages: result.pages,
    instant_preview: result.instant_preview || null,
    extractedAt: new Date().toISOString(),
  }
}
