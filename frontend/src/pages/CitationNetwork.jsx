import React, { useState } from 'react'
import {
  Share2,
  ArrowDownLeft,
  ArrowUpRight,
  TrendingUp,
  Calendar,
  BookOpen,
  AlertCircle,
} from 'lucide-react'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts'
import { CITATION_NETWORK_DATA } from '../data/citationNetworkData'

const customTooltipStyle = {
  background: '#141522',
  border: '1px solid #2d2e42',
  borderRadius: 8,
  color: '#e2e8f0',
  fontSize: 12,
  padding: '8px 12px',
}

export default function CitationNetwork({ userPapers = [] }) {
  const [selectedPaperId, setSelectedPaperId] = useState('p1')

  const activeFlow = CITATION_NETWORK_DATA.citationFlow[selectedPaperId] || CITATION_NETWORK_DATA.citationFlow.p1
  const selectedPaper = CITATION_NETWORK_DATA.nodes.find(n => n.id === selectedPaperId)

  return (
    <div className="citation-network-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><Share2 size={14} /> SAMPLE CITATION REFERENCE EXPLORER</div>
          <h2>Citation Network Explorer</h2>
          <p>
            Displays static reference citation examples. Your personal Supabase paper relationships
            are managed on the Knowledge Graph page via <code>/api/relationships/</code>.
          </p>
        </div>

        <div className="citation-paper-selector">
          <span className="selector-label">Sample Root Paper:</span>
          <select
            className="citation-select"
            value={selectedPaperId}
            onChange={(e) => setSelectedPaperId(e.target.value)}
          >
            <option value="p1">[Sample] Attention Is All You Need (2017)</option>
            <option value="p2">[Sample] BERT: Deep Bidirectional Transformers (2019)</option>
            <option value="p3">[Sample] Retrieval-Augmented Generation (2020)</option>
          </select>
        </div>
      </div>

      <div className="notice-box" style={{ marginBottom: 18 }}>
        <AlertCircle size={16} />
        <span>
          Sample Reference Preview: The FastAPI backend does not currently provide a citation-inflow/outflow API
          for your {userPapers.length} uploaded paper(s). Use <b>Knowledge Graph</b> for live Supabase paper relationships.
        </span>
      </div>

      <div className="stat-grid" style={{ marginBottom: 18 }}>
        <div className="stat-card">
          <div className="stat-top">
            <span>Sample Inflow Citations</span>
            <div className="stat-icon"><ArrowDownLeft size={16} /></div>
          </div>
          <div className="stat-value">{activeFlow.inflowCount.toLocaleString()}</div>
          <small>Sample reference figure</small>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Sample Outflow References</span>
            <div className="stat-icon"><ArrowUpRight size={16} /></div>
          </div>
          <div className="stat-value">{activeFlow.outflowCount}</div>
          <small>Sample reference figure</small>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Citation Velocity</span>
            <div className="stat-icon"><TrendingUp size={16} /></div>
          </div>
          <div className="stat-value">{selectedPaper?.velocity || 'High'}</div>
          <small>Sample indicator</small>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Publication Venue</span>
            <div className="stat-icon"><Calendar size={16} /></div>
          </div>
          <div className="stat-value">{selectedPaper?.venue || 'NeurIPS'}</div>
          <small>Year {selectedPaper?.year || 2017}</small>
        </div>
      </div>

      <div className="panel chart-panel" style={{ marginBottom: 18 }}>
        <div className="panel-title">
          <div>
            <h3>Sample Citation Growth Over Time (2017–2024)</h3>
            <p>Static reference illustration</p>
          </div>
          <span className="sample-tag">SAMPLE REFERENCE DATA</span>
        </div>
        <div style={{ width: '100%', height: 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={CITATION_NETWORK_DATA.citationHistoryByYear} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid stroke="#222336" vertical={false} />
              <XAxis dataKey="year" tick={{ fill: '#8b8ea3', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#727589', fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={customTooltipStyle} />
              <Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: 11, paddingBottom: 10 }} />
              <Area type="monotone" dataKey="attention" name="Attention Is All You Need" stroke="#8b5cf6" strokeWidth={2} fillOpacity={0.2} fill="#8b5cf6" />
              <Area type="monotone" dataKey="bert" name="BERT" stroke="#38bdf8" strokeWidth={2} fillOpacity={0.2} fill="#38bdf8" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-title">
            <div className="flow-title-wrap">
              <div className="flow-badge inflow"><ArrowDownLeft size={14} /> Sample Inflow</div>
              <h3>Subsequent Works</h3>
            </div>
          </div>
          <div className="flow-paper-list">
            {activeFlow.inflowKeyPapers.map((paper, idx) => (
              <div className="flow-paper-card" key={idx}>
                <div className="flow-paper-icon"><BookOpen size={16} /></div>
                <div className="flow-paper-info">
                  <b>{paper.title}</b>
                  <span>Published {paper.year}</span>
                </div>
                <div className="flow-citations">
                  <b>{paper.citations.toLocaleString()}</b>
                  <small>Citations</small>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-title">
            <div className="flow-title-wrap">
              <div className="flow-badge outflow"><ArrowUpRight size={14} /> Sample Outflow</div>
              <h3>Referenced Works</h3>
            </div>
          </div>
          <div className="flow-paper-list">
            {activeFlow.outflowKeyPapers.map((paper, idx) => (
              <div className="flow-paper-card" key={idx}>
                <div className="flow-paper-icon"><BookOpen size={16} /></div>
                <div className="flow-paper-info">
                  <b>{paper.title}</b>
                  <span>Published {paper.year}</span>
                </div>
                <div className="flow-citations">
                  <b>{paper.citations.toLocaleString()}</b>
                  <small>Citations</small>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
