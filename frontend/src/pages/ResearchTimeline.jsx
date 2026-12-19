import React, { useState, useMemo } from 'react'
import {
  Clock3,
  Sparkles,
  ArrowUpRight,
  UploadCloud,
} from 'lucide-react'

export default function ResearchTimeline({
  authUser = null,
  userPapers = [],
  analysisHistory = [],
  onOpenPaper,
  onOpenAuth,
  onNavigate,
}) {
  const [selectedVenue, setSelectedVenue] = useState('All')

  const timelineEvents = useMemo(() => {
    return userPapers
      .map(paper => {
        const analysis = analysisHistory.find(a => a.paper_id === paper.id) || null
        const authors = Array.isArray(paper.authors)
          ? paper.authors.join(', ')
          : (paper.authors || 'Authors not listed')
        return {
          id: paper.id,
          year: paper.publication_year || null,
          title: paper.title,
          authors,
          venue: paper.journal || 'Unspecified Venue',
          summary: (analysis?.research_problem && analysis.research_problem !== 'Unable to Assess'
            ? analysis.research_problem
            : paper.abstract) || 'No abstract or analysis summary recorded yet.',
          hasAnalysis: Boolean(analysis),
          paper,
        }
      })
      .sort((a, b) => (a.year || 9999) - (b.year || 9999))
  }, [userPapers, analysisHistory])

  const venues = useMemo(
    () => ['All', ...new Set(timelineEvents.map(e => e.venue).filter(Boolean))],
    [timelineEvents],
  )

  const filteredEvents = useMemo(
    () => timelineEvents.filter(e => selectedVenue === 'All' || e.venue === selectedVenue),
    [timelineEvents, selectedVenue],
  )

  return (
    <div className="timeline-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><Clock3 size={14} /> CHRONOLOGICAL METADATA TIMELINE</div>
          <h2>Research Timeline</h2>
          <p>
            Chronological view of your saved research papers ordered by actual publication year
            and enriched with verified Gemini analysis problems when available.
          </p>
        </div>

        {venues.length > 1 && (
          <div className="timeline-filter">
            <span className="filter-label">Filter Venue:</span>
            <select
              className="filter-select"
              value={selectedVenue}
              onChange={(e) => setSelectedVenue(e.target.value)}
            >
              {venues.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
        )}
      </div>

      {!authUser ? (
        <div className="empty-panel">
          <Clock3 size={34} />
          <h3>Sign In to View Your Research Timeline</h3>
          <p>Your timeline is generated chronologically from your saved Supabase papers.</p>
          <button className="btn primary" onClick={onOpenAuth}>Sign In / Register</button>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="empty-panel">
          <Clock3 size={34} />
          <h3>No Papers in Timeline Yet</h3>
          <p>Save papers from Discover Papers or upload PDFs to view their chronological progression.</p>
          <button className="btn primary" onClick={() => onNavigate?.('Upload Papers')}>
            <UploadCloud size={15} /> Upload &amp; Analyze Paper
          </button>
        </div>
      ) : (
        <div className="timeline-stream-container">
          {filteredEvents.map((event, idx) => (
            <div className="timeline-entry-row" key={event.id}>
              <div className="timeline-date-col">
                <span className="date-badge">{event.venue}</span>
                <span className="year-large">{event.year || 'N/A'}</span>
              </div>

              <div className="timeline-spine">
                <div className="spine-dot" />
                {idx < filteredEvents.length - 1 && <div className="spine-line" />}
              </div>

              <div className="timeline-card">
                <div className="timeline-card-header">
                  <span className="milestone-pill">{event.hasAnalysis ? 'Analyzed' : 'Metadata Only'}</span>
                  <span className="topic-pill">{event.venue}</span>
                </div>

                <h3>{event.title}</h3>
                <p className="timeline-authors">{event.authors}</p>
                <p className="timeline-impact">{event.summary}</p>

                <div className="timeline-card-footer">
                  <button
                    className="btn secondary small-btn"
                    onClick={() => onOpenPaper(event.paper)}
                  >
                    <Sparkles size={14} /> Open in AI Analysis <ArrowUpRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
