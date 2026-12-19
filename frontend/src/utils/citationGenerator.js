/**
 * ResearchLens Citation Generator
 * Generates accurate academic citations across APA 7th, IEEE, MLA 9th, Chicago, and BibTeX formats.
 */

function normalizeAuthorsStr(rawAuthors) {
  if (Array.isArray(rawAuthors)) {
    return rawAuthors.filter(Boolean).map(a => String(a).trim()).join(', ')
  }
  if (typeof rawAuthors === 'string') return rawAuthors.trim()
  return ''
}

export function formatAuthorsAPA(rawAuthors) {
  const authorsStr = normalizeAuthorsStr(rawAuthors)
  if (!authorsStr) return 'Anonymous'
  const authors = authorsStr.split(/,|and/).map(a => a.trim()).filter(Boolean)
  if (authors.length === 0) return 'Anonymous'
  if (authors.length === 1) return authors[0]
  if (authors.length === 2) return `${authors[0]} & ${authors[1]}`
  return `${authors[0]} et al.`
}

export function formatAuthorsIEEE(rawAuthors) {
  const authorsStr = normalizeAuthorsStr(rawAuthors)
  if (!authorsStr) return 'Anon.'
  const authors = authorsStr.split(/,|and/).map(a => a.trim()).filter(Boolean)
  if (authors.length === 0) return 'Anon.'
  if (authors.length <= 3) return authors.join(', ')
  return `${authors[0]} et al.`
}

export function generateAPA(paper) {
  const authors = formatAuthorsAPA(paper.authors || paper.metadata?.author)
  const year = paper.year || paper.publication_year || new Date().getFullYear()
  const title = paper.title || paper.metadata?.title || paper.filename || 'Untitled Paper'
  const venue = paper.venue || paper.journal || paper.metadata?.subject || 'arXiv preprint'
  const doi = paper.doi ? ` https://doi.org/${paper.doi}` : ''
  return `${authors} (${year}). ${title}. ${venue}.${doi}`
}

export function generateIEEE(paper) {
  const authors = formatAuthorsIEEE(paper.authors || paper.metadata?.author)
  const title = paper.title || paper.metadata?.title || paper.filename || 'Untitled Paper'
  const venue = paper.venue || paper.journal || paper.metadata?.subject || 'Proc. Conf.'
  const year = paper.year || paper.publication_year || new Date().getFullYear()
  const doi = paper.doi ? `, doi: ${paper.doi}` : ''
  return `${authors}, "${title}," in ${venue}, ${year}${doi}.`
}

export function generateMLA(paper) {
  const authorsStr = normalizeAuthorsStr(paper.authors || paper.metadata?.author)
  const firstAuthor = authorsStr ? authorsStr.split(',')[0].trim() : 'Unknown'
  const title = paper.title || paper.metadata?.title || paper.filename || 'Untitled Paper'
  const venue = paper.venue || paper.journal || paper.metadata?.subject || 'Academic Journal'
  const year = paper.year || paper.publication_year || new Date().getFullYear()
  return `${firstAuthor}, et al. "${title}." ${venue}, ${year}.`
}

export function generateChicago(paper) {
  const authors = normalizeAuthorsStr(paper.authors || paper.metadata?.author) || 'Unknown'
  const title = paper.title || paper.metadata?.title || paper.filename || 'Untitled Paper'
  const venue = paper.venue || paper.journal || paper.metadata?.subject || 'Academic Press'
  const year = paper.year || paper.publication_year || new Date().getFullYear()
  return `${authors}. "${title}." ${venue} (${year}).`
}

export function generateBibTeX(paper) {
  const authors = normalizeAuthorsStr(paper.authors || paper.metadata?.author) || 'Unknown'
  const firstAuthor = authors.split(/[\s,]+/)[0].toLowerCase().replace(/[^a-z]/g, '') || 'unknown'
  const year = paper.year || paper.publication_year || new Date().getFullYear()
  const safeId = String(paper.id || 'ref').replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
  const key = `${firstAuthor}${year}${safeId}`
  const title = (paper.title || paper.metadata?.title || paper.filename || 'Untitled Paper').replace(/[{}]/g, '')
  const booktitle = paper.venue || paper.journal || paper.metadata?.subject || 'arXiv'

  return `@article{${key},
  author    = {${authors}},
  title     = {${title}},
  journal   = {${booktitle}},
  year      = {${year}}${paper.doi ? `,\n  doi       = {${paper.doi}}` : ''}
}`
}

export function generateCitations(paper) {
  return {
    APA: generateAPA(paper),
    IEEE: generateIEEE(paper),
    MLA: generateMLA(paper),
    Chicago: generateChicago(paper),
    BibTeX: generateBibTeX(paper),
  }
}

export function downloadBibTeXFile(paper) {
  const bibtex = generateBibTeX(paper)
  const blob = new Blob([bibtex], { type: 'application/x-bibtex;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${(paper.title || 'citation').toLowerCase().replace(/[^a-z0-9]/g, '-').slice(0, 30)}.bib`
  a.click()
  URL.revokeObjectURL(url)
}
