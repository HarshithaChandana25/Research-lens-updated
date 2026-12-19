/**
 * ResearchLens Local Preference Storage Service
 * Used only for non-sensitive UI preferences, temporary browser-only highlights,
 * and session activity logs. Server-managed entities (papers, saved papers,
 * collections, notes, comparisons, and analysis history) are persisted via Supabase.
 */

import { readStoredArray, writeStoredArray } from '../utils/localStorage'

export const KEYS = {
  HIGHLIGHTS: 'researchlens-highlights',
  ACTIVITY: 'researchlens-activity',
  SETTINGS: 'researchlens-settings',
}

export function getStoredHighlights() {
  return readStoredArray(KEYS.HIGHLIGHTS).filter(h => h && typeof h === 'object' && !Array.isArray(h))
}

export function saveStoredHighlights(highlights) {
  writeStoredArray(KEYS.HIGHLIGHTS, highlights)
}

export function logActivity(action, details, paperTitle = null) {
  try {
    const current = readStoredArray(KEYS.ACTIVITY)
    const entry = {
      id: `act-${Date.now()}`,
      action,
      details,
      paperTitle,
      timestamp: new Date().toISOString(),
    }
    const updated = [entry, ...current].slice(0, 50)
    writeStoredArray(KEYS.ACTIVITY, updated)
    return entry
  } catch (e) {
    console.error('Failed to log activity:', e)
    return null
  }
}

export function getRecentActivity() {
  return readStoredArray(KEYS.ACTIVITY)
}

export function getSettings() {
  try {
    const stored = localStorage.getItem(KEYS.SETTINGS)
    if (stored) return JSON.parse(stored)
  } catch {
    // Ignore storage read errors
  }
  return {
    citationStyle: 'IEEE',
    autoSaveNotes: true,
    showPageNumbers: true,
    theme: 'Dark Navy',
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings))
  } catch (e) {
    console.error('Failed to save settings:', e)
  }
}
