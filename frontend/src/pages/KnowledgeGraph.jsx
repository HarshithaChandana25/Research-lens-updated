import React, { useState, useMemo, useEffect } from 'react'
import {
  Network,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Plus,
  LoaderCircle,
} from 'lucide-react'

export default function KnowledgeGraph({
  authUser = null,
  userPapers = [],
  relationships = [],
  graphData = null,
  onCreateRelationship,
  onOpenAuth,
  onNavigate,
}) {
  const [selectedNode, setSelectedNode] = useState(null)
  const [zoomLevel, setZoomLevel] = useState(1)
  const [sourceId, setSourceId] = useState('')
  const [targetId, setTargetId] = useState('')
  const [relType, setRelType] = useState('Cites')
  const [relDesc, setRelDesc] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (userPapers.length >= 2) {
      if (!sourceId) setSourceId(userPapers[0].id)
      if (!targetId) setTargetId(userPapers[1].id)
    }
  }, [userPapers, sourceId, targetId])

  const nodes = useMemo(() => graphData?.nodes || [], [graphData])
  const edges = useMemo(() => graphData?.edges || [], [graphData])

  const nodePositions = useMemo(() => {
    const coords = {}
    const count = Math.max(nodes.length, 1)
    const cx = 470
    const cy = 280
    const radius = Math.min(210, 90 + count * 18)
    nodes.forEach((n, idx) => {
      if (count === 1) {
        coords[n.id] = { x: cx, y: cy }
      } else {
        const angle = (2 * Math.PI * idx) / count - Math.PI / 2
        coords[n.id] = {
          x: Math.round(cx + radius * Math.cos(angle)),
          y: Math.round(cy + radius * Math.sin(angle)),
        }
      }
    })
    return coords
  }, [nodes])

  const handleAddRelationship = async (e) => {
    e.preventDefault()
    if (!authUser) {
      onOpenAuth?.('login')
      return
    }
    if (!sourceId || !targetId || submitting) return
    setSubmitting(true)
    setError('')
    try {
      await onCreateRelationship?.({
        source_paper_id: sourceId,
        target_paper_id: targetId,
        relationship_type: relType,
        description: relDesc,
      })
      setRelDesc('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create relationship.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="knowledge-graph-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><Network size={14} /> BACKEND NETWORKX KNOWLEDGE GRAPH</div>
          <h2>Paper Relationship Knowledge Graph</h2>
          <p>
            Visualizes real paper nodes and directed relationships retrieved from FastAPI (<code>GET /api/relationships/graph</code>).
          </p>
        </div>

        <div className="graph-legend-strip">
          <span className="legend-item"><i className="legend-dot paper" /> Saved Papers ({nodes.length})</span>
          <span className="legend-item"><i className="legend-line" /> Relationships ({edges.length})</span>
        </div>
      </div>

      {!authUser ? (
        <div className="empty-panel">
          <Network size={34} />
          <h3>Sign In to View Your Knowledge Graph</h3>
          <p>Your paper relationships and graph topology are stored in Supabase per user.</p>
          <button className="btn primary" onClick={onOpenAuth}>Sign In / Register</button>
        </div>
      ) : (
        <>
          {error && (
            <div className="status-banner error" role="alert" style={{ marginBottom: 14 }}>
              <span>{error}</span>
            </div>
          )}

          {userPapers.length >= 2 && (
            <form className="create-note-card" onSubmit={handleAddRelationship} style={{ marginBottom: 16 }}>
              <div className="card-form-header">
                <h4><Plus size={15} /> Link Two Papers in Supabase</h4>
              </div>
              <div className="form-row-3">
                <div className="form-group">
                  <label>Source Paper</label>
                  <select value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
                    {userPapers.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Relationship Type</label>
                  <select value={relType} onChange={(e) => setRelType(e.target.value)}>
                    <option value="Cites">Cites</option>
                    <option value="Extends">Extends</option>
                    <option value="Improves">Improves</option>
                    <option value="Contradicts">Contradicts</option>
                    <option value="Replicates">Replicates</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Target Paper</label>
                  <select value={targetId} onChange={(e) => setTargetId(e.target.value)}>
                    {userPapers.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label>Description (Optional)</label>
                <input
                  value={relDesc}
                  onChange={(e) => setRelDesc(e.target.value)}
                  placeholder="Briefly explain how the source paper relates to the target paper..."
                />
              </div>
              <div className="form-actions-right">
                <button type="submit" className="btn primary small-btn" disabled={submitting}>
                  {submitting ? <LoaderCircle size={14} className="spin" /> : <Plus size={14} />}
                  Add Relationship
                </button>
              </div>
            </form>
          )}

          {nodes.length === 0 ? (
            <div className="empty-panel">
              <Network size={34} />
              <h3>No Papers in Knowledge Graph Yet</h3>
              <p>Save papers in your Supabase library and link relationships between them to render the graph.</p>
              <button className="btn primary" onClick={() => onNavigate('Upload Papers')}>Upload a Paper</button>
            </div>
          ) : (
            <>
              <div className="graph-toolbar">
                <span>Showing {nodes.length} paper node(s) and {edges.length} relationship edge(s)</span>
                <div className="zoom-controls">
                  <button className="icon-btn" onClick={() => setZoomLevel(p => Math.min(1.8, p + 0.15))} title="Zoom In">
                    <ZoomIn size={16} />
                  </button>
                  <span className="zoom-label">{Math.round(zoomLevel * 100)}%</span>
                  <button className="icon-btn" onClick={() => setZoomLevel(p => Math.max(0.6, p - 0.15))} title="Zoom Out">
                    <ZoomOut size={16} />
                  </button>
                  <button className="icon-btn" onClick={() => setZoomLevel(1)} title="Reset Zoom">
                    <RotateCcw size={15} />
                  </button>
                </div>
              </div>

              <div className="graph-layout">
                <div className="graph-canvas-wrap">
                  <svg
                    viewBox="0 0 940 560"
                    className="interactive-svg-canvas"
                    style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'top left' }}
                  >
                    {edges.map((e, idx) => {
                      const src = nodePositions[e.source]
                      const tgt = nodePositions[e.target]
                      if (!src || !tgt) return null
                      const midX = (src.x + tgt.x) / 2
                      const midY = (src.y + tgt.y) / 2
                      return (
                        <g key={e.id || idx}>
                          <line
                            x1={src.x}
                            y1={src.y}
                            x2={tgt.x}
                            y2={tgt.y}
                            stroke="#8b5cf6"
                            strokeWidth={2}
                          />
                          <text x={midX} y={midY - 6} fill="#cbd5e1" fontSize={10} textAnchor="middle">
                            {e.relationship_type}
                          </text>
                        </g>
                      )
                    })}

                    {nodes.map(n => {
                      const pos = nodePositions[n.id]
                      if (!pos) return null
                      const isSelected = selectedNode?.id === n.id
                      return (
                        <g key={n.id} className="graph-node" onClick={() => setSelectedNode(n)}>
                          <circle
                            cx={pos.x}
                            cy={pos.y}
                            r={isSelected ? 15 : 12}
                            fill="#a78bfa"
                            stroke={isSelected ? '#ffffff' : '#1e1b2e'}
                            strokeWidth={isSelected ? 3 : 2}
                          />
                          <text
                            x={pos.x + 16}
                            y={pos.y + 4}
                            fill={isSelected ? '#ffffff' : '#e2e8f0'}
                            fontSize={11}
                          >
                            {n.label.length > 36 ? `${n.label.slice(0, 33)}...` : n.label}
                          </text>
                        </g>
                      )
                    })}
                  </svg>
                </div>

                <aside className="graph-details-aside">
                  {selectedNode ? (
                    <div className="node-inspector-card">
                      <div className="inspector-header">
                        <span className="node-type-tag paper">PAPER NODE</span>
                        <button className="icon-btn small" onClick={() => setSelectedNode(null)}>×</button>
                      </div>
                      <h3>{selectedNode.label}</h3>
                      <div className="inspector-fields">
                        <div className="inspector-row">
                          <b>Authors:</b>
                          <span>{Array.isArray(selectedNode.authors) && selectedNode.authors.length ? selectedNode.authors.join(', ') : 'N/A'}</span>
                        </div>
                        <div className="inspector-row">
                          <b>Year:</b>
                          <span>{selectedNode.publication_year || 'N/A'}</span>
                        </div>
                        <div className="inspector-row">
                          <b>Journal:</b>
                          <span>{selectedNode.journal || 'N/A'}</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="inspector-empty">
                      <Network size={28} />
                      <b>Node Inspector</b>
                      <p>Click any paper node to view metadata, or inspect the {relationships.length} recorded edge(s).</p>
                    </div>
                  )}
                </aside>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
