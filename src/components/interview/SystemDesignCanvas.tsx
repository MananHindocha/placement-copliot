"use client";

import React, { useState, useCallback, useMemo, useEffect } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Panel,
  useNodesState,
  useEdgesState,
  addEdge,
  Handle,
  Position,
  type Node,
  type Edge,
  type Connection,
  BackgroundVariant,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Laptop,
  Globe,
  Network,
  ShieldCheck,
  Cpu,
  Database,
  Zap,
  Layers,
  HardDrive,
  AlertTriangle,
  CheckCircle2,
  Send,
  Plus,
  RefreshCw,
  Sparkles,
  ChevronRight,
  ShieldAlert,
} from "lucide-react";
import {
  analyzeArchitectureGraph,
  type ArchitectureGraph,
  type ArchitectureNodeType,
  type SPOFAlert,
} from "@/lib/interview/architecture-analyzer";

// ─── Custom Architectural Node Component ─────────────────────────────────────

interface CustomNodeData {
  title: string;
  subtitle?: string;
  nodeType: ArchitectureNodeType;
  technology?: string;
  isReplicated?: boolean;
  instances?: number;
  hasSPOF?: boolean;
  spofTitle?: string;
  [key: string]: unknown;
}

function ArchitectureCustomNode({ id, data }: { id: string; data: CustomNodeData }) {
  const isSPOF = Boolean(data.hasSPOF);

  const getIcon = () => {
    switch (data.nodeType) {
      case "client":
        return <Laptop className="w-4 h-4 text-sky-400" />;
      case "cdn":
        return <Globe className="w-4 h-4 text-cyan-400" />;
      case "load_balancer":
        return <Network className="w-4 h-4 text-violet-400" />;
      case "api_gateway":
        return <ShieldCheck className="w-4 h-4 text-emerald-400" />;
      case "microservice":
        return <Cpu className="w-4 h-4 text-indigo-400" />;
      case "database":
        return <Database className="w-4 h-4 text-amber-400" />;
      case "cache":
        return <Zap className="w-4 h-4 text-yellow-400" />;
      case "queue":
        return <Layers className="w-4 h-4 text-fuchsia-400" />;
      case "storage":
        return <HardDrive className="w-4 h-4 text-blue-400" />;
      default:
        return <Cpu className="w-4 h-4 text-zinc-400" />;
    }
  };

  return (
    <div
      className={`relative min-w-[170px] max-w-[210px] rounded-xl p-3 backdrop-blur-xl transition-all duration-300 font-sans shadow-lg select-none ${
        isSPOF
          ? "bg-rose-950/40 border-2 border-rose-500 ring-4 ring-rose-500/20 shadow-[0_0_25px_rgba(244,63,94,0.35)] animate-pulse"
          : "bg-zinc-950/90 border border-white/[0.12] hover:border-white/30 hover:shadow-[0_0_20px_rgba(255,255,255,0.06)]"
      }`}
    >
      {/* Top Specular Edge Highlight */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />

      {/* Target & Source Handles */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2.5 !h-2.5 !bg-zinc-700 !border-2 !border-white/40 !rounded-full -left-1.5"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!w-2.5 !h-2.5 !bg-indigo-500 !border-2 !border-white/60 !rounded-full -right-1.5"
      />
      <Handle
        type="target"
        position={Position.Top}
        className="!w-2.5 !h-2.5 !bg-zinc-700 !border-2 !border-white/40 !rounded-full -top-1.5"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className="!w-2.5 !h-2.5 !bg-indigo-500 !border-2 !border-white/60 !rounded-full -bottom-1.5"
      />

      <div className="flex items-start gap-2.5">
        <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08] shrink-0">
          {getIcon()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[9px] font-mono uppercase tracking-[0.18em] text-zinc-400 truncate">
              {data.nodeType}
            </span>
            {isSPOF && (
              <span className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-rose-500/20 text-rose-300 text-[8px] font-mono font-bold uppercase tracking-wider">
                <AlertTriangle className="w-2.5 h-2.5" />
                SPOF
              </span>
            )}
          </div>
          <div className="text-xs font-semibold text-zinc-100 truncate mt-0.5">
            {data.title}
          </div>
          {data.technology && (
            <div className="text-[10px] text-zinc-400 font-mono truncate">
              {data.technology}
            </div>
          )}
        </div>
      </div>

      {isSPOF && data.spofTitle && (
        <div className="mt-2 text-[9px] font-mono text-rose-300 bg-rose-500/10 border border-rose-500/20 px-1.5 py-1 rounded truncate">
          {data.spofTitle}
        </div>
      )}
    </div>
  );
}

const nodeTypes = {
  architectureNode: ArchitectureCustomNode,
};

// ─── Pre-built Starter Architecture Templates ────────────────────────────────

const TEMPLATES: Record<string, { label: string; nodes: Node[]; edges: Edge[] }> = {
  url_shortener: {
    label: "Distributed URL Shortener (TinyURL)",
    nodes: [
      {
        id: "client-1",
        type: "architectureNode",
        position: { x: 50, y: 150 },
        data: { title: "Web & Mobile Clients", nodeType: "client", technology: "HTTPS / REST" },
      },
      {
        id: "cdn-1",
        type: "architectureNode",
        position: { x: 260, y: 150 },
        data: { title: "Cloudflare Edge CDN", nodeType: "cdn", technology: "Static Assets & Geo Routing" },
      },
      {
        id: "apigw-1",
        type: "architectureNode",
        position: { x: 470, y: 150 },
        data: { title: "API Gateway", nodeType: "api_gateway", technology: "Rate Limiting & Auth" },
      },
      {
        id: "service-1",
        type: "architectureNode",
        position: { x: 680, y: 150 },
        data: { title: "URL Redirect Service", nodeType: "microservice", technology: "Golang / Kube Cluster", instances: 3 },
      },
      {
        id: "cache-1",
        type: "architectureNode",
        position: { x: 900, y: 70 },
        data: { title: "Redis Cache Cluster", nodeType: "cache", technology: "LRU Hot-Key Cache" },
      },
      {
        id: "db-1",
        type: "architectureNode",
        position: { x: 900, y: 230 },
        data: { title: "PostgreSQL Primary", nodeType: "database", technology: "Aurora Multi-AZ", isReplicated: true },
      },
    ],
    edges: [
      { id: "e1", source: "client-1", target: "cdn-1", animated: true },
      { id: "e2", source: "cdn-1", target: "apigw-1", animated: true },
      { id: "e3", source: "apigw-1", target: "service-1", animated: true },
      { id: "e4", source: "service-1", target: "cache-1" },
      { id: "e5", source: "service-1", target: "db-1" },
    ],
  },
  ecommerce_spof: {
    label: "Checkout Pipeline (Fragile with SPOFs)",
    nodes: [
      {
        id: "client-1",
        type: "architectureNode",
        position: { x: 80, y: 160 },
        data: { title: "Browser Client", nodeType: "client", technology: "React SPA" },
      },
      {
        id: "service-1",
        type: "architectureNode",
        position: { x: 340, y: 160 },
        data: { title: "Checkout Monolith", nodeType: "microservice", technology: "Node.js (Single Pod)" },
      },
      {
        id: "db-1",
        type: "architectureNode",
        position: { x: 600, y: 160 },
        data: { title: "MySQL DB Instance", nodeType: "database", technology: "Single EC2 Instance", isReplicated: false },
      },
    ],
    edges: [
      { id: "e1", source: "client-1", target: "service-1", animated: true },
      { id: "e2", source: "service-1", target: "db-1" },
    ],
  },
  chat_slack: {
    label: "Real-Time Message Engine (Slack/Kafka)",
    nodes: [
      {
        id: "client-1",
        type: "architectureNode",
        position: { x: 50, y: 160 },
        data: { title: "Active Mobile Clients", nodeType: "client", technology: "WebSocket / WSS" },
      },
      {
        id: "alb-1",
        type: "architectureNode",
        position: { x: 260, y: 160 },
        data: { title: "AWS Network Load Balancer", nodeType: "load_balancer", technology: "NLB L4 Passthrough" },
      },
      {
        id: "service-1",
        type: "architectureNode",
        position: { x: 470, y: 160 },
        data: { title: "Chat Connection Gateway", nodeType: "microservice", technology: "Rust WebSocket Engine" },
      },
      {
        id: "queue-1",
        type: "architectureNode",
        position: { x: 680, y: 80 },
        data: { title: "Apache Kafka Event Bus", nodeType: "queue", technology: "Partitioned Message Log" },
      },
      {
        id: "cache-1",
        type: "architectureNode",
        position: { x: 680, y: 240 },
        data: { title: "Redis Presence Store", nodeType: "cache", technology: "Online/Offline Heartbeats" },
      },
      {
        id: "db-1",
        type: "architectureNode",
        position: { x: 900, y: 80 },
        data: { title: "Cassandra / ScyllaDB", nodeType: "database", technology: "Multi-Node Wide-Column Store", isReplicated: true },
      },
    ],
    edges: [
      { id: "e1", source: "client-1", target: "alb-1", animated: true },
      { id: "e2", source: "alb-1", target: "service-1", animated: true },
      { id: "e3", source: "service-1", target: "queue-1" },
      { id: "e4", source: "service-1", target: "cache-1" },
      { id: "e5", source: "queue-1", target: "db-1" },
    ],
  },
};

// ─── Component Props ─────────────────────────────────────────────────────────

export interface SystemDesignCanvasProps {
  onSendArchitectureToAgent?: (graph: ArchitectureGraph, analysis: ReturnType<typeof analyzeArchitectureGraph>) => void;
  isAgentThinking?: boolean;
  highlightedSpofs?: string[];
}

export default function SystemDesignCanvas({
  onSendArchitectureToAgent,
  isAgentThinking = false,
  highlightedSpofs = [],
}: SystemDesignCanvasProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState(TEMPLATES.url_shortener.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(TEMPLATES.url_shortener.edges);
  const [selectedTemplate, setSelectedTemplate] = useState<string>("url_shortener");
  const [activeTab, setActiveTab] = useState<"critique" | "palette">("critique");

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge({ ...params, animated: true }, eds)),
    [setEdges]
  );

  // Convert ReactFlow nodes and edges into normalized ArchitectureGraph
  const architectureGraph = useMemo<ArchitectureGraph>(() => {
    return {
      nodes: nodes.map((n) => {
        const d = (n.data || {}) as CustomNodeData;
        return {
          id: n.id,
          type: d.nodeType || "microservice",
          label: d.title || n.id,
          data: {
            title: d.title || n.id,
            subtitle: d.subtitle,
            technology: d.technology,
            instances: d.instances,
            isReplicated: d.isReplicated,
          },
          position: n.position,
        };
      }),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: typeof e.label === "string" ? e.label : undefined,
        animated: Boolean(e.animated),
      })),
    };
  }, [nodes, edges]);

  // Run deterministic SPOF and resilience analysis
  const analysis = useMemo(() => {
    return analyzeArchitectureGraph(architectureGraph);
  }, [architectureGraph]);

  // Annotate nodes with SPOF flags dynamically
  useEffect(() => {
    const spofMap = new Map<string, string>();
    for (const spof of analysis.spofs) {
      if (spof.nodeId && spof.nodeId !== "none") {
        spofMap.set(spof.nodeId, spof.title);
      }
    }
    // Also include server-highlighted SPOFs from LangGraph
    for (const id of highlightedSpofs) {
      if (!spofMap.has(id)) {
        spofMap.set(id, "Agent Flagged Bottleneck");
      }
    }

    setNodes((current) =>
      current.map((n) => {
        const hasSPOF = spofMap.has(n.id);
        const spofTitle = spofMap.get(n.id);
        const currentData = (n.data || {}) as CustomNodeData;
        if (currentData.hasSPOF === hasSPOF && currentData.spofTitle === spofTitle) {
          return n;
        }
        return {
          ...n,
          data: {
            ...currentData,
            hasSPOF,
            spofTitle,
          },
        };
      })
    );
  }, [analysis.spofs, highlightedSpofs]);

  // Quick-Add Node helper
  const handleAddNode = (type: ArchitectureNodeType, title: string, tech: string) => {
    const newId = `${type}-${Date.now().toString(36)}`;
    const newNode: Node = {
      id: newId,
      type: "architectureNode",
      position: {
        x: 200 + Math.random() * 200,
        y: 120 + Math.random() * 150,
      },
      data: {
        title,
        nodeType: type,
        technology: tech,
        isReplicated: type === "database" ? false : true,
      },
    };
    setNodes((nds) => [...nds, newNode]);
  };

  // Load starter template
  const handleLoadTemplate = (key: string) => {
    const t = TEMPLATES[key];
    if (t) {
      setSelectedTemplate(key);
      setNodes(t.nodes);
      setEdges(t.edges);
    }
  };

  const handleSendToInterviewer = () => {
    if (onSendArchitectureToAgent) {
      onSendArchitectureToAgent(architectureGraph, analysis);
    }
  };

  return (
    <div className="relative w-full h-[620px] rounded-2xl border border-white/[0.08] bg-[#050508] overflow-hidden flex flex-col font-sans">
      {/* Top Architectural Whiteboard Header */}
      <div className="shrink-0 px-4 py-2.5 border-b border-white/[0.08] bg-zinc-950/70 backdrop-blur-xl flex flex-wrap items-center justify-between gap-3 z-10">
        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-500/10 border border-violet-500/25 text-[10px] font-mono uppercase tracking-[0.18em] text-violet-300">
            <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
            <span>Interactive System Design Canvas</span>
          </div>
          <span className="text-xs text-zinc-400 font-mono hidden md:inline">
            Drag to arrange • Connect ports • Real-time SPOF critique
          </span>
        </div>

        {/* Template Quick Switcher */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 hidden sm:inline">
            Template:
          </span>
          <select
            value={selectedTemplate}
            onChange={(e) => handleLoadTemplate(e.target.value)}
            className="bg-white/[0.04] border border-white/[0.12] rounded-lg px-2.5 py-1 text-xs text-zinc-200 font-mono focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            {Object.entries(TEMPLATES).map(([key, t]) => (
              <option key={key} value={key} className="bg-zinc-950 text-zinc-200">
                {t.label}
              </option>
            ))}
          </select>

          {/* Action: Submit to Interviewer */}
          {onSendArchitectureToAgent && (
            <button
              type="button"
              onClick={handleSendToInterviewer}
              disabled={isAgentThinking || nodes.length === 0}
              className="px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white font-mono text-xs font-semibold transition-all cursor-pointer shadow-sm flex items-center gap-1.5 ml-2"
            >
              {isAgentThinking ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Agent Evaluating...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Defend Architecture</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Main Canvas + Floating Inspector Workspace */}
      <div className="relative flex-1 w-full h-full">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.3}
          maxZoom={1.5}
          proOptions={{ hideAttribution: true }}
          className="bg-[#050508]"
        >
          <Background
            color="#ffffff"
            gap={24}
            size={1}
            variant={BackgroundVariant.Dots}
            className="opacity-[0.07]"
          />
          <Controls className="!bg-zinc-950 !border !border-white/[0.12] !rounded-xl !p-1 !fill-zinc-300" />
          <MiniMap
            nodeColor={(n) => {
              const d = (n.data || {}) as CustomNodeData;
              return d.hasSPOF ? "#f43f5e" : "#6366f1";
            }}
            className="!bg-zinc-950/80 !border !border-white/[0.12] !rounded-xl"
            maskColor="rgba(5, 5, 8, 0.7)"
          />

          {/* Top-Right Glass Inspector Panel */}
          <Panel position="top-right" className="!m-3">
            <div className="w-80 rounded-2xl bg-zinc-950/90 border border-white/[0.12] backdrop-blur-xl p-3.5 space-y-3 shadow-2xl">
              {/* Tab Selector */}
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab("critique")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer ${
                      activeTab === "critique"
                        ? "bg-white/[0.08] text-white"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    Live Critique
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("palette")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer ${
                      activeTab === "palette"
                        ? "bg-white/[0.08] text-white"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    + Add Nodes
                  </button>
                </div>

                {/* Score Pill */}
                <div
                  className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold tabular-nums border ${
                    analysis.resilienceScore >= 85
                      ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                      : analysis.resilienceScore >= 60
                      ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                      : "bg-rose-500/10 text-rose-300 border-rose-500/30"
                  }`}
                >
                  {analysis.resilienceScore}/100 Resilience
                </div>
              </div>

              {activeTab === "critique" ? (
                <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                  <div className="text-[11px] text-zinc-300 leading-relaxed font-sans">
                    {analysis.summary}
                  </div>

                  {/* SPOF Alert List */}
                  {analysis.spofs.length > 0 ? (
                    <div className="space-y-2">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-rose-400 flex items-center gap-1 font-semibold">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>Identified Vulnerabilities ({analysis.spofs.length})</span>
                      </div>
                      {analysis.spofs.map((spof) => (
                        <div
                          key={spof.id}
                          className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                            spof.severity === "CRITICAL"
                              ? "bg-rose-500/10 border-rose-500/25 text-rose-200"
                              : spof.severity === "WARNING"
                              ? "bg-amber-500/10 border-amber-500/25 text-amber-200"
                              : "bg-sky-500/10 border-sky-500/25 text-sky-200"
                          }`}
                        >
                          <div className="flex items-center justify-between font-semibold">
                            <span className="truncate">{spof.title}</span>
                            <span className="text-[9px] font-mono uppercase px-1.5 py-0.2 rounded bg-black/40">
                              {spof.severity}
                            </span>
                          </div>
                          <p className="text-[11px] opacity-90 leading-relaxed">
                            {spof.explanation}
                          </p>
                          <div className="text-[10px] font-mono text-zinc-300 pt-1 border-t border-white/[0.06]">
                            <span className="font-semibold text-emerald-400">Mitigation: </span>
                            {spof.mitigation}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-2 text-xs text-emerald-300">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Zero Single Points of Failure detected. High availability verified.</span>
                    </div>
                  )}

                  {/* Architectural Strengths */}
                  {analysis.strengths.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                        Design Strengths
                      </div>
                      {analysis.strengths.map((str, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-1.5 text-[11px] text-zinc-300"
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                          <span className="truncate">{str}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                /* Palette Tab */
                <div className="space-y-2 max-h-[360px] overflow-y-auto">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                    Click to add component:
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { type: "client" as const, title: "Client App", tech: "Mobile / Web", icon: Laptop },
                      { type: "cdn" as const, title: "Edge CDN", tech: "Cloudflare / Akamai", icon: Globe },
                      { type: "load_balancer" as const, title: "Load Balancer", tech: "AWS ALB / NGINX", icon: Network },
                      { type: "api_gateway" as const, title: "API Gateway", tech: "Kong / Envoy", icon: ShieldCheck },
                      { type: "microservice" as const, title: "Microservice", tech: "Go / Node Pods", icon: Cpu },
                      { type: "database" as const, title: "PostgreSQL DB", tech: "Aurora Multi-AZ", icon: Database },
                      { type: "cache" as const, title: "Redis Cache", tech: "Cluster Mode", icon: Zap },
                      { type: "queue" as const, title: "Kafka Broker", tech: "Partitioned Log", icon: Layers },
                      { type: "storage" as const, title: "Object Store", tech: "AWS S3 Bucket", icon: HardDrive },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.type + item.title}
                          type="button"
                          onClick={() => handleAddNode(item.type, item.title, item.tech)}
                          className="p-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] flex items-center gap-2 text-left transition-all cursor-pointer"
                        >
                          <Icon className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-zinc-200 truncate">
                              {item.title}
                            </div>
                            <div className="text-[9px] font-mono text-zinc-400 truncate">
                              {item.tech}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </Panel>
        </ReactFlow>
      </div>
    </div>
  );
}
