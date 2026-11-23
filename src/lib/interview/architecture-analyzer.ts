/**
 * Placement Co-pilot: Deterministic Architecture Topology Analyzer (Phase 2)
 *
 * Evaluates system design node-edge graphs for Single Points of Failure (SPOFs),
 * resilience anti-patterns, missing tiers, and architectural best practices.
 * 100% deterministic, zero paid dependencies, $0 cost.
 */

export type ArchitectureNodeType =
  | "client"
  | "cdn"
  | "load_balancer"
  | "api_gateway"
  | "microservice"
  | "database"
  | "cache"
  | "queue"
  | "storage";

export interface ArchitectureNodeData {
  title: string;
  subtitle?: string;
  technology?: string;
  instances?: number;
  isReplicated?: boolean;
  notes?: string;
}

export interface ArchitectureNode {
  id: string;
  type: ArchitectureNodeType | string;
  label?: string;
  data: ArchitectureNodeData;
  position?: { x: number; y: number };
}

export interface ArchitectureEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  animated?: boolean;
}

export interface ArchitectureGraph {
  nodes: ArchitectureNode[];
  edges: ArchitectureEdge[];
}

export interface SPOFAlert {
  id: string;
  nodeId: string;
  severity: "CRITICAL" | "WARNING" | "INFO";
  title: string;
  explanation: string;
  mitigation: string;
}

export interface ArchitectureAnalysisResult {
  resilienceScore: number;
  spofs: SPOFAlert[];
  strengths: string[];
  summary: string;
  nodeClassification: Record<string, ArchitectureNodeType>;
}

/**
 * Normalizes node type strings to canonical ArchitectureNodeType
 */
function normalizeNodeType(rawType: string, title?: string, tech?: string): ArchitectureNodeType {
  const combined = `${rawType} ${title || ""} ${tech || ""}`.toLowerCase();
  if (combined.includes("client") || combined.includes("user") || combined.includes("browser") || combined.includes("mobile")) {
    return "client";
  }
  if (combined.includes("cdn") || combined.includes("cloudfront") || combined.includes("cloudflare") || combined.includes("edge")) {
    return "cdn";
  }
  if (combined.includes("load") || combined.includes("balancer") || combined.includes("alb") || combined.includes("nlb") || combined.includes("nginx")) {
    return "load_balancer";
  }
  if (combined.includes("gateway") || combined.includes("api-gw") || combined.includes("kong") || combined.includes("traefik")) {
    return "api_gateway";
  }
  if (combined.includes("cache") || combined.includes("redis") || combined.includes("memcached")) {
    return "cache";
  }
  if (combined.includes("queue") || combined.includes("kafka") || combined.includes("rabbit") || combined.includes("sqs") || combined.includes("pubsub")) {
    return "queue";
  }
  if (combined.includes("storage") || combined.includes("s3") || combined.includes("bucket") || combined.includes("blob")) {
    return "storage";
  }
  if (combined.includes("db") || combined.includes("database") || combined.includes("postgres") || combined.includes("mysql") || combined.includes("mongo")) {
    return "database";
  }
  return "microservice";
}

/**
 * Deterministically analyzes the graph topology for SPOFs, unbuffered bottlenecks, and missing layers.
 */
export function analyzeArchitectureGraph(graph: ArchitectureGraph): ArchitectureAnalysisResult {
  const nodes = graph.nodes || [];
  const edges = graph.edges || [];

  if (nodes.length === 0) {
    return {
      resilienceScore: 0,
      spofs: [
        {
          id: "spof-empty",
          nodeId: "none",
          severity: "WARNING",
          title: "Canvas is Empty",
          explanation: "No architecture nodes have been added to the whiteboard.",
          mitigation: "Drop a Client, API Gateway, Microservice, and Database to model your distributed design.",
        },
      ],
      strengths: [],
      summary: "Empty architecture canvas. Place components or load a starter template.",
      nodeClassification: {},
    };
  }

  // 1. Build adjacency maps
  const nodeMap = new Map<string, ArchitectureNode>();
  const nodeTypeMap: Record<string, ArchitectureNodeType> = {};
  const outgoing = new Map<string, Set<string>>();
  const incoming = new Map<string, Set<string>>();

  for (const node of nodes) {
    nodeMap.set(node.id, node);
    const resolvedType = normalizeNodeType(node.type, node.data?.title, node.data?.technology);
    nodeTypeMap[node.id] = resolvedType;
    outgoing.set(node.id, new Set());
    incoming.set(node.id, new Set());
  }

  for (const edge of edges) {
    if (outgoing.has(edge.source) && incoming.has(edge.target)) {
      outgoing.get(edge.source)!.add(edge.target);
      incoming.get(edge.target)!.add(edge.source);
    }
  }

  const spofs: SPOFAlert[] = [];
  const strengths: string[] = [];
  let penalty = 0;

  // Count component kinds
  const dbs = nodes.filter((n) => nodeTypeMap[n.id] === "database");
  const services = nodes.filter((n) => nodeTypeMap[n.id] === "microservice");
  const clients = nodes.filter((n) => nodeTypeMap[n.id] === "client");
  const caches = nodes.filter((n) => nodeTypeMap[n.id] === "cache");
  const queues = nodes.filter((n) => nodeTypeMap[n.id] === "queue");
  const gateways = nodes.filter((n) => nodeTypeMap[n.id] === "api_gateway" || nodeTypeMap[n.id] === "load_balancer");

  // Check 1: Direct Client to Database Exposure (CRITICAL)
  for (const client of clients) {
    const targets = outgoing.get(client.id) || new Set();
    for (const targetId of targets) {
      if (nodeTypeMap[targetId] === "database") {
        spofs.push({
          id: `spof-direct-db-${client.id}-${targetId}`,
          nodeId: targetId,
          severity: "CRITICAL",
          title: "Direct Client-to-Database Exposure",
          explanation: `Node "${nodeMap.get(targetId)?.data?.title || targetId}" is receiving direct incoming connections from client "${client.data?.title || client.id}". This leaks database credentials and bypasses authorization.`,
          mitigation: "Place an API Gateway and Microservice tier between the client and database with strict VPC peering.",
        });
        penalty += 35;
      }
    }
  }

  // Check 2: Single Point of Failure Database (CRITICAL)
  if (dbs.length === 1) {
    const singleDb = dbs[0];
    const isReplicated = singleDb.data?.isReplicated || (singleDb.data?.instances && singleDb.data.instances > 1);
    if (!isReplicated) {
      spofs.push({
        id: `spof-single-db-${singleDb.id}`,
        nodeId: singleDb.id,
        severity: "CRITICAL",
        title: "Single Database Instance (Zero Failover)",
        explanation: `Database "${singleDb.data?.title || "Database"}" is a hard Single Point of Failure (SPOF). An AZ outage or unhandled hardware crash will cause total platform downtime and data unavailability.`,
        mitigation: "Configure an Active-Passive standby replica or Multi-AZ read-pool with automated failover via Patroni/RDS.",
      });
      penalty += 30;
    } else {
      strengths.push(`Database tier (${singleDb.data?.title}) is configured with multi-instance replication.`);
    }
  } else if (dbs.length > 1) {
    strengths.push(`Distributed database tier present (${dbs.length} nodes with replication/sharding).`);
  }

  // Check 3: Missing Ingress Gateway / Load Balancer (WARNING)
  if (clients.length > 0 && gateways.length === 0) {
    for (const client of clients) {
      spofs.push({
        id: `spof-no-gateway-${client.id}`,
        nodeId: client.id,
        severity: "WARNING",
        title: "Missing Ingress Gateway / Load Balancer",
        explanation: `Client traffic from "${client.data?.title || client.id}" flows directly without an API Gateway or Load Balancer. Ingress lacks rate limiting, SSL termination, and horizontal traffic distribution.`,
        mitigation: "Insert an API Gateway (e.g. Kong, AWS API GW) or Load Balancer (ALB) before downstream services.",
      });
      penalty += 20;
    }
  } else if (gateways.length > 0) {
    strengths.push(`Ingress tier protected by ${gateways.length} API Gateway / Load Balancer instance(s).`);
  }

  // Check 4: Unbuffered Asynchronous Writes / Missing Message Queue (WARNING)
  if (services.length > 0 && dbs.length > 0 && queues.length === 0) {
    // If services directly connect to DB with high write load
    const directDbWriters = services.filter((s) => {
      const targets = outgoing.get(s.id) || new Set();
      return Array.from(targets).some((t) => nodeTypeMap[t] === "database");
    });

    if (directDbWriters.length > 0) {
      spofs.push({
        id: `spof-unbuffered-writes-${directDbWriters[0].id}`,
        nodeId: directDbWriters[0].id,
        severity: "WARNING",
        title: "Unbuffered Asynchronous Ingestion",
        explanation: `Service "${directDbWriters[0].data?.title || directDbWriters[0].id}" writes directly to the database without a message queue. High traffic bursts or spikes risk saturating database connection pools.`,
        mitigation: "Buffer asynchronous writes and event streams with Kafka or AWS SQS with worker consumer pools.",
      });
      penalty += 15;
    }
  } else if (queues.length > 0) {
    strengths.push(`Message queue tier present (${queues.length} queue broker(s) buffering asynchronous workloads).`);
  }

  // Check 5: Missing Caching Layer (INFO / WARNING)
  if (dbs.length > 0 && caches.length === 0) {
    spofs.push({
      id: "spof-missing-cache",
      nodeId: dbs[0].id,
      severity: "INFO",
      title: "Missing In-Memory Caching Tier",
      explanation: "All read queries hit the persistent database layer directly. Under peak read traffic, this will spike p99 latency and DB CPU utilization.",
      mitigation: "Introduce a Redis or Memcached cluster using the Cache-Aside pattern for hot reads.",
    });
    penalty += 10;
  } else if (caches.length > 0) {
    strengths.push(`In-memory caching layer active (${caches.length} cache node(s) reducing read I/O).`);
  }

  // Check 6: Isolated Disconnected Nodes (INFO)
  for (const node of nodes) {
    const inCount = incoming.get(node.id)?.size || 0;
    const outCount = outgoing.get(node.id)?.size || 0;
    if (inCount === 0 && outCount === 0 && nodes.length > 1) {
      spofs.push({
        id: `spof-isolated-${node.id}`,
        nodeId: node.id,
        severity: "INFO",
        title: "Dangling Unconnected Component",
        explanation: `Node "${node.data?.title || node.id}" has no incoming or outgoing connections in the topology.`,
        mitigation: "Connect this node into the request flow or remove it from the canvas.",
      });
      penalty += 5;
    }
  }

  // Calculate final resilience score [0, 100]
  const resilienceScore = Math.max(0, Math.min(100, 100 - penalty));

  let summary = "";
  if (resilienceScore >= 85) {
    summary = `Staff-grade resilient architecture (${resilienceScore}/100). Redundant data layer, buffered writes, and ingress decoupling established.`;
  } else if (resilienceScore >= 60) {
    summary = `Moderate resilience (${resilienceScore}/100). Core flow works, but ${spofs.length} architectural bottleneck(s) require mitigation before Staff+ sign-off.`;
  } else {
    summary = `High fragility detected (${resilienceScore}/100). Critical Single Points of Failure and unbuffered DB dependencies identified.`;
  }

  return {
    resilienceScore,
    spofs,
    strengths,
    summary,
    nodeClassification: nodeTypeMap,
  };
}
