import React from 'react'
import {
  BookOpen,
  Bookmark,
  Compass,
  FileText,
  UploadCloud,
  ArrowUpRight,
  Sparkles,
  GitCompareArrows,
  Layers,
  LoaderCircle,
} from 'lucide-react'
import TopicDistributionChart from '../components/charts/TopicDistributionChart'
import PublicationYearChart from '../components/charts/PublicationYearChart'

export default function Dashboard({
  authUser = null,
  userPapers = [],
  analysisHistory = [],
  comparisons = [],
  researchTrends = null,
  samplePapers = [],
  recentActivities = [],
  syncLoading = false,
  onNavigate,
  onOpenAuth,
  onOpenPaper,
}) {
  const totalAnalyzed = analysisHistory.length
  const totalSaved = userPapers.length
  const totalComparisons = comparisons.length

  const journalChartData = (researchTrends?.publications_by_journal || []).map(item => ({
    name: item.journal,
    count: item.count,
  }))

  const yearChartData = (researchTrends?.publications_by_year || []).map(item => ({
    name: String(item.year),
    count: item.count,
  }))

  const uniqueJournals = journalChartData.length

  return (
    <div className="dashboard-page">
      <div className="hero-banner">
        <div className="hero-copy">
          <div className="hero-chip">
            <Sparkles size={13} /> RESEARCHLENS PLATFORM
          </div>
          <h2>
            From Information Overload<br />
            to <span>Empirical Clarity.</span>
          </h2>
          <p>
            Extract full-text manuscripts with PyMuPDF, run structured Gemini AI analysis,
            verify reproducibility evidence, and persist your research library in Supabase.
          </p>
          <div className="hero-actions">
            <button
              className="btn hero-btn"
              onClick={() => onNavigate('Upload Papers')}
            >
              <UploadCloud size={16} /> Upload & Extract PDF
            </button>
            {authUser ? (
              <button
                className="btn secondary hero-btn-subtle"
                onClick={() => onNavigate('My Library')}
              >
                <Bookmark size={16} /> My Supabase Library
              </button>
            ) : (
              <button
                className="btn secondary hero-btn-subtle"
                onClick={onOpenAuth}
              >
                <Compass size={16} /> Sign In to Sync
              </button>
            )}
          </div>
        </div>

        <div className="hero-art">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="core">
            <Sparkles size={46} />
          </div>
          <div className="orbit-node node-a"><BookOpen size={16} /></div>
          <div className="orbit-node node-b"><Layers size={16} /></div>
          <div className="orbit-node node-c"><GitCompareArrows size={16} /></div>
          <div className="orbit-node node-d"><FileText size={16} /></div>
        </div>
        <div className="hero-glow" />
      </div>

      {syncLoading && (
        <div className="notice-box" style={{ marginBottom: 14 }}>
          <LoaderCircle size={15} className="spin" />
          <span>Syncing your papers, analyses, and trends from Supabase...</span>
        </div>
      )}

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span>Saved Analyses</span>
            <div className="stat-icon"><FileText size={17} /></div>
          </div>
          <div className="stat-value">{authUser ? totalAnalyzed : '—'}</div>
          <small>{authUser ? 'Persisted in Supabase' : 'Sign in to view'}</small>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Papers in Library</span>
            <div className="stat-icon"><Bookmark size={17} /></div>
          </div>
          <div className="stat-value">{authUser ? totalSaved : '—'}</div>
          <small>{authUser ? 'Linked via saved_papers' : 'Sign in to view'}</small>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Publication Venues</span>
            <div className="stat-icon"><Compass size={17} /></div>
          </div>
          <div className="stat-value">{authUser ? uniqueJournals : '—'}</div>
          <small>{authUser ? 'From /api/trends/' : 'Sign in to view'}</small>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Saved Comparisons</span>
            <div className="stat-icon"><GitCompareArrows size={17} /></div>
          </div>
          <div className="stat-value">{authUser ? totalComparisons : '—'}</div>
          <small>{authUser ? 'Persisted in Supabase' : 'Sign in to view'}</small>
        </div>
      </div>

      <div className="dashboard-grid">
        <div className="panel chart-panel">
          <div className="panel-title">
            <div>
              <h3>Publications by Journal / Venue</h3>
              <p>Live aggregation from backend <code>GET /api/trends/</code></p>
            </div>
            <span className="sample-tag">{authUser ? 'LIVE BACKEND TRENDS' : 'SIGN IN REQUIRED'}</span>
          </div>
          {authUser && journalChartData.length > 0 ? (
            <TopicDistributionChart data={journalChartData} />
          ) : (
            <div className="trend-empty">
              {authUser
                ? 'No journal metadata in your saved papers yet. Save papers with a journal/venue to populate this chart.'
                : 'Sign in and save papers to view your live research trends.'}
            </div>
          )}
        </div>

        <div className="panel chart-panel">
          <div className="panel-title">
            <div>
              <h3>Publications by Year</h3>
              <p>Live aggregation from backend <code>GET /api/trends/</code></p>
            </div>
            <span className="sample-tag">{authUser ? 'LIVE BACKEND TRENDS' : 'SIGN IN REQUIRED'}</span>
          </div>
          {authUser && yearChartData.length > 0 ? (
            <PublicationYearChart data={yearChartData} />
          ) : (
            <div className="trend-empty">
              {authUser
                ? 'No publication year data in your saved papers yet.'
                : 'Sign in and save papers to view publication year trends.'}
            </div>
          )}
        </div>
      </div>

      <div className="dashboard-grid" style={{ marginTop: 14 }}>
        <section className="panel">
          <div className="panel-title">
            <div>
              <h3>Saved AI Analyses</h3>
              <p>{authUser ? 'Your recent Gemini analyses in Supabase' : `Sample reference corpus (${samplePapers.length} papers)`}</p>
            </div>
            <button className="text-link" onClick={() => onNavigate('AI Paper Analysis')}>
              Open workspace <ArrowUpRight size={14} />
            </button>
          </div>

          {authUser ? (
            analysisHistory.length === 0 ? (
              <div className="trend-empty">
                No saved analyses yet. Upload a PDF and run Gemini analysis to store it here.
              </div>
            ) : (
              <div className="recent-list">
                {analysisHistory.slice(0, 4).map(item => (
                  <div
                    className="recent-item"
                    key={item.id}
                    onClick={() => {
                      const linkedPaper = userPapers.find(p => p.id === item.paper_id)
                      onOpenPaper(linkedPaper || { ...item, title: item.research_title, analysis: item })
                    }}
                  >
                    <div className="recent-item-icon"><FileText size={16} /></div>
                    <div className="recent-item-info">
                      <b>{item.research_title || 'Saved Analysis'}</b>
                      <span>{Array.isArray(item.authors) && item.authors.length ? item.authors.join(', ') : 'Authors unavailable'}</span>
                    </div>
                    <span className="recent-item-badge">
                      {item.created_at ? new Date(item.created_at).toLocaleDateString() : 'Saved'}
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="trend-empty">
              Sign in to view your saved Supabase papers and Gemini analyses, or explore Sample Reference papers in Discover Papers.
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-title">
            <div>
              <h3>Session Activity Log</h3>
              <p>Actions recorded in this browser session</p>
            </div>
            <span className="status-pill">{authUser ? 'Authenticated' : 'Guest'}</span>
          </div>

          {recentActivities.length === 0 ? (
            <div className="trend-empty">No recent activity yet.</div>
          ) : (
            <div className="activity-timeline">
              {recentActivities.slice(0, 4).map((act, index) => (
                <div className="activity-entry" key={act.id || index}>
                  <div className="activity-marker">
                    <span className="activity-dot" />
                    {index < Math.min(recentActivities.length, 4) - 1 && <span className="activity-line" />}
                  </div>
                  <div className="activity-details">
                    <b>{act.action}</b>
                    <p>{act.details} {act.paperTitle && <span className="activity-paper">• {act.paperTitle}</span>}</p>
                    <small>{new Date(act.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="quick-actions-strip">
        <button className="quick-action-card" onClick={() => onNavigate('Upload Papers')}>
          <div className="quick-action-icon"><UploadCloud size={20} /></div>
          <div>
            <b>Upload New Paper</b>
            <span>PyMuPDF extraction + Gemini analysis</span>
          </div>
          <ArrowUpRight size={16} />
        </button>

        <button className="quick-action-card" onClick={() => onNavigate('Reproducibility Checker')}>
          <div className="quick-action-icon"><Sparkles size={20} /></div>
          <div>
            <b>Reproducibility Audit</b>
            <span>10-item evidence-verified checklist</span>
          </div>
          <ArrowUpRight size={16} />
        </button>

        <button className="quick-action-card" onClick={() => onNavigate('Compare Papers')}>
          <div className="quick-action-icon"><GitCompareArrows size={20} /></div>
          <div>
            <b>Compare Papers</b>
            <span>Side-by-side matrices saved to Supabase</span>
          </div>
          <ArrowUpRight size={16} />
        </button>
      </div>
    </div>
  )
}
