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
  FolderOpen,
} from 'lucide-react'
import TopicDistributionChart from '../components/charts/TopicDistributionChart'
import PublicationYearChart from '../components/charts/PublicationYearChart'

export default function Dashboard({
  authUser = null,
  userPapers = [],
  analysisHistory = [],
  collections = [],
  comparisons = [],
  researchTrends = null,
  recentActivities = [],
  syncLoading = false,
  onNavigate,
  onOpenAuth,
  onOpenPaper,
}) {
  const totalAnalyzed = analysisHistory.length
  const totalSaved = userPapers.length
  const totalCollections = collections.length
  const totalComparisons = comparisons.length

  const journalChartData = (researchTrends?.publications_by_journal || []).map(item => ({
    name: item.journal,
    count: item.count,
  }))

  const yearChartData = (researchTrends?.publications_by_year || []).map(item => ({
    name: String(item.year),
    count: item.count,
  }))

  const topAuthors = researchTrends?.top_authors || []
  const topAlgorithms = researchTrends?.top_algorithms || []
  const topDatasets = researchTrends?.top_datasets || []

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
            Discover real academic papers via OpenAlex &amp; Semantic Scholar, extract PDFs with PyMuPDF,
            run staged Gemini AI analysis, verify reproducibility evidence, and sync everything in Supabase.
          </p>
          <div className="hero-actions">
            <button
              className="btn hero-btn"
              onClick={() => onNavigate('Upload Papers')}
            >
              <UploadCloud size={16} /> Upload &amp; Extract PDF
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
          <span>Syncing your papers, analyses, collections, and trends from Supabase...</span>
        </div>
      )}

      <div className="stat-grid">
        <div className="stat-card" onClick={() => onNavigate('My Library')} style={{ cursor: 'pointer' }}>
          <div className="stat-top">
            <span>Papers in Library</span>
            <div className="stat-icon"><Bookmark size={17} /></div>
          </div>
          <div className="stat-value">{authUser ? totalSaved : '—'}</div>
          <small>{authUser ? 'Saved in Supabase' : 'Sign in to view'}</small>
        </div>

        <div className="stat-card" onClick={() => onNavigate('AI Paper Analysis')} style={{ cursor: 'pointer' }}>
          <div className="stat-top">
            <span>Saved Analyses</span>
            <div className="stat-icon"><FileText size={17} /></div>
          </div>
          <div className="stat-value">{authUser ? totalAnalyzed : '—'}</div>
          <small>{authUser ? 'Gemini structured audits' : 'Sign in to view'}</small>
        </div>

        <div className="stat-card" onClick={() => onNavigate('My Library')} style={{ cursor: 'pointer' }}>
          <div className="stat-top">
            <span>Collections</span>
            <div className="stat-icon"><FolderOpen size={17} /></div>
          </div>
          <div className="stat-value">{authUser ? totalCollections : '—'}</div>
          <small>{authUser ? `${totalComparisons} comparison(s)` : 'Sign in to view'}</small>
        </div>

        <div className="stat-card" onClick={() => onNavigate('Discover Papers')} style={{ cursor: 'pointer' }}>
          <div className="stat-top">
            <span>Publication Venues</span>
            <div className="stat-icon"><Compass size={17} /></div>
          </div>
          <div className="stat-value">{authUser ? journalChartData.length : '—'}</div>
          <small>{authUser ? 'From /api/trends/' : 'Sign in to view'}</small>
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

      {authUser && (topAuthors.length > 0 || topAlgorithms.length > 0 || topDatasets.length > 0) && (
        <div className="panel" style={{ marginTop: 14 }}>
          <div className="panel-title">
            <div>
              <h3>Extracted Research Trends (Authors, Algorithms &amp; Datasets)</h3>
              <p>Aggregated strictly from your saved papers and Gemini analyses</p>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginTop: 10 }}>
            <div>
              <b style={{ fontSize: 12, color: '#a78bfa' }}>Top Authors</b>
              <div className="model-pills" style={{ marginTop: 6 }}>
                {topAuthors.length ? topAuthors.slice(0, 6).map(a => (
                  <span key={a.author} className="model-pill">{a.author} ({a.count})</span>
                )) : <small style={{ color: '#94a3b8' }}>No authors extracted yet</small>}
              </div>
            </div>
            <div>
              <b style={{ fontSize: 12, color: '#38bdf8' }}>Algorithms &amp; Models</b>
              <div className="model-pills" style={{ marginTop: 6 }}>
                {topAlgorithms.length ? topAlgorithms.slice(0, 6).map(a => (
                  <span key={a.name} className="model-pill">{a.name} ({a.count})</span>
                )) : <small style={{ color: '#94a3b8' }}>Analyze papers to extract algorithms</small>}
              </div>
            </div>
            <div>
              <b style={{ fontSize: 12, color: '#34d399' }}>Datasets</b>
              <div className="model-pills" style={{ marginTop: 6 }}>
                {topDatasets.length ? topDatasets.slice(0, 6).map(d => (
                  <span key={d.name} className="model-pill">{d.name} ({d.count})</span>
                )) : <small style={{ color: '#94a3b8' }}>Analyze papers to extract datasets</small>}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="dashboard-grid" style={{ marginTop: 14 }}>
        <section className="panel">
          <div className="panel-title">
            <div>
              <h3>Recently Saved Papers &amp; Analyses</h3>
              <p>{authUser ? 'Your latest records in Supabase' : 'Sign in to view your saved papers'}</p>
            </div>
            <button className="text-link" onClick={() => onNavigate('My Library')}>
              Open library <ArrowUpRight size={14} />
            </button>
          </div>

          {authUser ? (
            userPapers.length === 0 && analysisHistory.length === 0 ? (
              <div className="trend-empty">
                No papers or analyses yet. Upload a PDF or discover papers to populate your workspace.
              </div>
            ) : (
              <div className="recent-list">
                {(userPapers.length ? userPapers : analysisHistory).slice(0, 4).map(item => (
                  <div
                    className="recent-item"
                    key={item.id}
                    onClick={() => onOpenPaper(item.title ? item : { ...item, title: item.research_title, analysis: item })}
                  >
                    <div className="recent-item-icon"><FileText size={16} /></div>
                    <div className="recent-item-info">
                      <b>{item.title || item.research_title || 'Saved Paper'}</b>
                      <span>
                        {Array.isArray(item.authors) && item.authors.length
                          ? item.authors.join(', ')
                          : (item.authors || 'Authors unavailable')}
                      </span>
                    </div>
                    <span className="recent-item-badge">
                      {item.publication_year || (item.created_at ? new Date(item.created_at).toLocaleDateString() : 'Saved')}
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="trend-empty">
              Sign in to view your saved Supabase papers and Gemini analyses, or explore Discover Papers.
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
