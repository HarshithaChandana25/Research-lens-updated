import React, { useState, useMemo, useEffect, useRef } from 'react'
import {
  Network,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Plus,
  LoaderCircle,
  Search,
  Trash2,
  ArrowUpRight,
} from 'lucide-react'

const NODE_COLORS = {
  paper: '#a78bfa',
  author: '#38bdf8',
  venue: '#f59e0b',
  methodology: '#34d399',
  dataset: '#f472b6',
}

export default function KnowledgeGraph({
  authUser = null,
  userPapers = [],
  relationships = [],
  graphData = null,
  onCreateRelationship,
  onDeleteRelationship,
  onOpenPaper,
  onOpenAuth,
  onNavigate,
}) {
  const [selectedNode, setSelectedNode] = useState(null)
  const [zoomLevel, setZoomLevel] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [isPanning, setIsPanning] = useState(false)
  const panOriginRef = useRef({ x: 0, y: 0 })

  const [nodeFilter, setNodeFilter] = useState('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [showEntityNodes, setShowEntityNodes] = useState(true)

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

  const allNodes = useMemo(() => {
    const paperNodes = (graphData?.nodes || []).map(n => ({ ...n, node_type: n.node_type || 'paper' }))
    if (!showEntityNodes) return paperNodes
    const entityNodes = graphData?.entity_nodes || []
    return [...paperNodes, ...entityNodes]
  }, [graphData, showEntityNodes])

  const allEdges = useMemo(() => {
    const paperEdges = graphData?.edges || []
    if (!showEntityNodes) return paperEdges
    const entityEdges = graphData?.entity_edges || []
    return [...paperEdges, ...entityEdges]
  }, [graphData, showEntityNodes])

  const visibleNodes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return allNodes.filter(n => {
      if (nodeFilter !== 'all' && n.node_type !== nodeFilter) return false
      if (q && !(n.label || '').toLowerCase().includes(q)) return false
      return true
    })
  }, [allNodes, nodeFilter, searchTerm])

  const visibleNodeIds = useMemo(() => new Set(visibleNodes.map(n => n.id)), [visibleNodes])

  const visibleEdges = useMemo(
    () => allEdges.filter(e => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target)),
    [allEdges, visibleNodeIds],
  )

  const nodePositions = useMemo(() => {
    const coords = {}
    const paperNodes = visibleNodes.filter(n => n.node_type === 'paper')
    const entityNodes = visibleNodes.filter(n => n.node_type !== 'paper')
    const cx = 470
    const cy = 280

    const pCount = Math.max(paperNodes.length, 1)
    const pRadius = pCount === 1 ? 0 : Math.min(155, 70 + pCount * 16)
    paperNodes.forEach((n, idx) => {
      if (pCount === 1) {
        coords[n.id] = { x: cx, y: cy }
      } else {
        const angle = (2 * Math.PI * idx) / pCount - Math.PI / 2
        coords[n.id] = {
          x: Math.round(cx + pRadius * Math.cos(angle)),
          y: Math.round(cy + pRadius * Math.sin(angle)),
        }
      }
    })

    const eCount = entityNodes.length
    const eRadius = Math.min(250, 185 + eCount * 4)
    entityNodes.forEach((n, idx) => {
      const angle = (2 * Math.PI * idx) / Math.max(eCount, 1) - Math.PI / 3
      coords[n.id] = {
        x: Math.round(cx + eRadius * Math.cos(angle)),
        y: Math.round(cy + eRadius * Math.sin(angle)),
      }
    })

    return coords
  }, [visibleNodes])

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

  const handleMouseDown = (e) => {
    if (e.target.closest('.graph-node')) return
    setIsPanning(true)
    panOriginRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y }
  }

  const handleMouseMove = (e) => {
    if (!isPanning) return
    setPan({
      x: e.clientX - panOriginRef.current.x,
      y: e.clientY - panOriginRef.current.y,
    })
  }

  const handleMouseUp = () => setIsPanning(false)

  const matchedPaperForInspector = selectedNode?.node_type === 'paper'
    ? userPapers.find(p => p.id === selectedNode.id)
    : null

  return (
    <div className="knowledge-graph-page">
      <div className="page-intro-box">
        <div className="intro-content">
          <div className="eyebrow"><Network size={14} /> VERIFIED NETWORKX KNOWLEDGE GRAPH</div>
          <h2>Paper Relationship Knowledge Graph</h2>
          <p>
            Interactive graph of saved papers, explicit paper relationships, and verified author, venue,
            methodology, and dataset metadata from <code>GET /api/relationships/graph</code>.
          </p>
        </div>

        <div className="graph-legend-strip" style={{ flexWrap: 'wrap' }}>
          <span className="legend-item"><i className="legend-dot" style={{ background: NODE_COLORS.paper }} /> Papers</span>
          <span className="legend-item"><i className="legend-dot" style={{ background: NODE_COLORS.author }} /> Authors</span>
          <span className="legend-item"><i className="legend-dot" style={{ background: NODE_COLORS.venue }} /> Venues</span>
          <span className="legend-item"><i className="legend-dot" style={{ background: NODE_COLORS.methodology }} /> Methods</span>
          <span className="legend-item"><i className="legend-dot" style={{ background: NODE_COLORS.dataset }} /> Datasets</span>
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

          {allNodes.length === 0 ? (
            <div className="empty-panel">
              <Network size={34} />
              <h3>No Papers in Knowledge Graph Yet</h3>
              <p>Save papers in your Supabase library and link relationships between them to render the graph.</p>
              <button className="btn primary" onClick={() => onNavigate('Upload Papers')}>Upload a Paper</button>
            </div>
          ) : (
            <>
              <div className="graph-toolbar" style={{ flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <div className="search-field-mini">
                    <Search size={14} />
                    <input
                      placeholder="Search nodes..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                  <select
                    className="filter-select"
                    value={nodeFilter}
                    onChange={(e) => setNodeFilter(e.target.value)}
                    aria-label="Filter node type"
                  >
                    <option value="all">All Node Types</option>
                    <option value="paper">Papers Only</option>
                    <option value="author">Authors Only</option>
                    <option value="venue">Venues Only</option>
                    <option value="methodology">Algorithms / Methods</option>
                    <option value="dataset">Datasets</option>
                  </select>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#cbd5e1' }}>
                    <input
                      type="checkbox"
                      checked={showEntityNodes}
                      onChange={(e) => setShowEntityNodes(e.target.checked)}
                    />
                    Show metadata entities
                  </label>
                </div>

                <div className="zoom-controls">
                  <span style={{ fontSize: 12, color: '#94a3b8', marginRight: 8 }}>
                    {visibleNodes.length} nodes · {visibleEdges.length} edges
                  </span>
                  <button className="icon-btn" onClick={() => setZoomLevel(p => Math.min(2.2, p + 0.15))} title="Zoom In">
                    <ZoomIn size={16} />
                  </button>
                  <span className="zoom-label">{Math.round(zoomLevel * 100)}%</span>
                  <button className="icon-btn" onClick={() => setZoomLevel(p => Math.max(0.5, p - 0.15))} title="Zoom Out">
                    <ZoomOut size={16} />
                  </button>
                  <button
                    className="icon-btn"
                    onClick={() => { setZoomLevel(1); setPan({ x: 0, y: 0 }) }}
                    title="Reset Zoom & Pan"
                  >
                    <RotateCcw size={15} />
                  </button>
                </div>
              </div>

              <div className="graph-layout">
                <div
                  className="graph-canvas-wrap"
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseUp}
                  style={{ cursor: isPanning ? 'grabbing' : 'grab' }}
                >
                  <svg
                    viewBox="0 0 940 560"
                    className="interactive-svg-canvas"
                    style={{
                      transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoomLevel})`,
                      transformOrigin: 'center center',
                    }}
                  >
                    {visibleEdges.map((e, idx) => {
                      const src = nodePositions[e.source]
                      const tgt = nodePositions[e.target]
                      if (!src || !tgt) return null
                      const midX = (src.x + tgt.x) / 2
                      const midY = (src.y + tgt.y) / 2
                      const isEntityEdge = String(e.id || '').startsWith('ent-')
                      return (
                        <g key={e.id || idx}>
                          <line
                            x1={src.x}
                            y1={src.y}
                            x2={tgt.x}
                            y2={tgt.y}
                            stroke={isEntityEdge ? '#475569' : '#8b5cf6'}
                            strokeDasharray={isEntityEdge ? '4 4' : undefined}
                            strokeWidth={isEntityEdge ? 1.2 : 2}
                          />
                          {!isEntityEdge && (
                            <text x={midX} y={midY - 6} fill="#cbd5e1" fontSize={10} textAnchor="middle">
                              {e.relationship_type}
                            </text>
                          )}
                        </g>
                      )
                    })}

                    {visibleNodes.map(n => {
                      const pos = nodePositions[n.id]
                      if (!pos) return null
                      const isSelected = selectedNode?.id === n.id
                      const color = NODE_COLORS[n.node_type] || NODE_COLORS.paper
                      const radius = n.node_type === 'paper' ? (isSelected ? 15 : 12) : (isSelected ? 11 : 8)
                      return (
                        <g key={n.id} className="graph-node" onClick={() => setSelectedNode(n)} style={{ cursor: 'pointer' }}>
                          <circle
                            cx={pos.x}
                            cy={pos.y}
                            r={radius}
                            fill={color}
                            stroke={isSelected ? '#ffffff' : '#1e1b2e'}
                            strokeWidth={isSelected ? 3 : 2}
                          />
                          <text
                            x={pos.x + radius + 5}
                            y={pos.y + 4}
                            fill={isSelected ? '#ffffff' : '#e2e8f0'}
                            fontSize={n.node_type === 'paper' ? 11 : 10}
                          >
                            {n.label.length > 32 ? `${n.label.slice(0, 29)}...` : n.label}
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
                        <span className="node-type-tag paper">{String(selectedNode.node_type || 'paper').toUpperCase()} NODE</span>
                        <button className="icon-btn small" onClick={() => setSelectedNode(null)}>×</button>
                      </div>
                      <h3>{selectedNode.label}</h3>
                      {selectedNode.node_type === 'paper' ? (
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
                          {matchedPaperForInspector && onOpenPaper && (
                            <button
                              className="btn primary small-btn"
                              style={{ marginTop: 10 }}
                              onClick={() => onOpenPaper(matchedPaperForInspector)}
                            >
                              Open Paper Details <ArrowUpRight size={13} />
                            </button>
                          )}
                        </div>
                      ) : (
                        <p style={{ fontSize: 12, color: '#cbd5e1', marginTop: 8 }}>
                          Verified {selectedNode.node_type} extracted from your saved library metadata and analyses.
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="inspector-empty">
                      <Network size={28} />
                      <b>Node Inspector</b>
                      <p>Drag canvas to pan, use controls to zoom, and click any node to inspect verified metadata.</p>
                    </div>
                  )}

                  {relationships.length > 0 && (
                    <div className="panel" style={{ marginTop: 12 }}>
                      <b style={{ fontSize: 12 }}>Saved Paper Links ({relationships.length})</b>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                        {relationships.slice(0, 6).map(rel => {
                          const src = userPapers.find(p => p.id === rel.source_paper_id)
                          const tgt = userPapers.find(p => p.id === rel.target_paper_id)
                          return (
                            <div key={rel.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, fontSize: 11, color: '#cbd5e1' }}>
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {src?.title || 'Paper'} → <b>{rel.relationship_type}</b> → {tgt?.title || 'Paper'}
                              </span>
                              {onDeleteRelationship && (
                                <button
                                  className="icon-btn small delete-btn"
                                  title="Delete relationship"
                                  onClick={() => onDeleteRelationship(rel.id).catch(e => setError(e.message))}
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          )
                        })}
                      </div>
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
