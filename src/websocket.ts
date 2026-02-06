/**
 * AgentOS SDK — WebSocket Client
 * Real-time event subscriptions via Socket.io
 */
import { io, Socket } from "socket.io-client";

// ── Event Types (mirror server-side) ───────────────────

export interface MemoryCreatedEvent {
  type: "memory:created";
  tenantId: string;
  agentId: string;
  path: string;
  versionId: string;
  createdAt: string;
  value?: unknown;
  tags?: string[];
}

export interface MemoryUpdatedEvent {
  type: "memory:updated";
  tenantId: string;
  agentId: string;
  path: string;
  versionId: string;
  createdAt: string;
  value?: unknown;
  tags?: string[];
}

export interface MemoryDeletedEvent {
  type: "memory:deleted";
  tenantId: string;
  agentId: string;
  path: string;
  versionId: string;
  deletedAt: string;
}

export interface MeshAgentOnlineEvent {
  type: "mesh:agent_online";
  tenantId: string;
  agentId: string;
  displayName: string;
  role?: string | null;
  capabilities: string[];
  lastSeenAt: string;
}

export interface MeshAgentOfflineEvent {
  type: "mesh:agent_offline";
  tenantId: string;
  agentId: string;
}

export interface MeshMessageEvent {
  type: "mesh:message";
  tenantId: string;
  messageId: string;
  fromAgent: string;
  toAgent: string;
  topic: string;
  body: string;
  messageType: string;
  priority: string;
  createdAt: string;
  parentId?: string | null;
}

export interface MeshTaskUpdateEvent {
  type: "mesh:task_update";
  tenantId: string;
  taskId: string;
  assignedBy: string;
  assignedTo: string;
  title: string;
  status: string;
  priority: string;
  createdAt: string;
  completedAt?: string | null;
  result?: string | null;
}

export interface KanbanTaskCreatedEvent {
  type: "kanban:task_created";
  tenantId: string;
  taskId: string;
  title: string;
  status: string;
  assignedTo?: string;
  assignedBy?: string;
  priority: string;
  createdAt: string;
}

export interface KanbanTaskMovedEvent {
  type: "kanban:task_moved";
  tenantId: string;
  taskId: string;
  fromStatus: string;
  toStatus: string;
  movedAt: string;
}

export interface KanbanTaskCompletedEvent {
  type: "kanban:task_completed";
  tenantId: string;
  taskId: string;
  completedAt: string;
  result?: string | null;
}

export interface ProjectCreatedEvent {
  type: "project:created";
  tenantId: string;
  projectId: string;
  name: string;
  status: string;
  createdAt: string;
}

export interface ProjectUpdatedEvent {
  type: "project:updated";
  tenantId: string;
  projectId: string;
  name: string;
  status: string;
  updatedAt: string;
  changes: Record<string, { from: unknown; to: unknown }>;
}

export interface ProjectActivityLoggedEvent {
  type: "project:activity_logged";
  tenantId: string;
  projectId: string;
  activityId: string;
  eventType: string;
  agentId: string | null;
  summary: string;
  createdAt: string;
}

export interface ProjectBrainstormAddedEvent {
  type: "project:brainstorm_added";
  tenantId: string;
  projectId: string;
  brainstormId: string;
  title: string;
  sourceAgent: string | null;
  status: string;
  createdAt: string;
}

// ── Event Map ──────────────────────────────────────────

export type WebSocketEventMap = {
  "memory:created": MemoryCreatedEvent;
  "memory:updated": MemoryUpdatedEvent;
  "memory:deleted": MemoryDeletedEvent;
  "mesh:agent_online": MeshAgentOnlineEvent;
  "mesh:agent_offline": MeshAgentOfflineEvent;
  "mesh:message": MeshMessageEvent;
  "mesh:task_update": MeshTaskUpdateEvent;
  "kanban:task_created": KanbanTaskCreatedEvent;
  "kanban:task_moved": KanbanTaskMovedEvent;
  "kanban:task_completed": KanbanTaskCompletedEvent;
  "project:created": ProjectCreatedEvent;
  "project:updated": ProjectUpdatedEvent;
  "project:activity_logged": ProjectActivityLoggedEvent;
  "project:brainstorm_added": ProjectBrainstormAddedEvent;
};

export type WebSocketEventName = keyof WebSocketEventMap;

// ── Connection State ───────────────────────────────────

export type ConnectionState = "disconnected" | "connecting" | "connected" | "error";

export interface ConnectionOptions {
  /** Auto-reconnect on disconnect (default: true) */
  autoReconnect?: boolean;
  /** Reconnection delay in ms (default: 1000) */
  reconnectDelay?: number;
  /** Max reconnection attempts (default: 10) */
  maxReconnectAttempts?: number;
  /** Connection timeout in ms (default: 10000) */
  timeout?: number;
}

// ── WebSocket Client ───────────────────────────────────

export class AgentOSWebSocket {
  private socket: Socket | null = null;
  private baseUrl: string;
  private apiKey: string;
  private options: Required<ConnectionOptions>;
  private listeners: Map<string, Set<(event: unknown) => void>> = new Map();
  private reconnectAttempts = 0;
  private _state: ConnectionState = "disconnected";

  constructor(baseUrl: string, apiKey: string, options?: ConnectionOptions) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.apiKey = apiKey;
    this.options = {
      autoReconnect: options?.autoReconnect ?? true,
      reconnectDelay: options?.reconnectDelay ?? 1000,
      maxReconnectAttempts: options?.maxReconnectAttempts ?? 10,
      timeout: options?.timeout ?? 10000,
    };
  }

  /** Current connection state */
  get state(): ConnectionState {
    return this._state;
  }

  /** Whether currently connected */
  get connected(): boolean {
    return this._state === "connected";
  }

  /** Connect to the WebSocket server */
  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.socket?.connected) {
        resolve();
        return;
      }

      this._state = "connecting";

      this.socket = io(this.baseUrl, {
        auth: { token: this.apiKey },
        transports: ["websocket", "polling"],
        timeout: this.options.timeout,
        reconnection: this.options.autoReconnect,
        reconnectionDelay: this.options.reconnectDelay,
        reconnectionAttempts: this.options.maxReconnectAttempts,
      });

      this.socket.on("connect", () => {
        this._state = "connected";
        this.reconnectAttempts = 0;
        resolve();
      });

      this.socket.on("connect_error", (err) => {
        this._state = "error";
        if (this.reconnectAttempts === 0) {
          reject(new Error(`WebSocket connection failed: ${err.message}`));
        }
        this.reconnectAttempts++;
      });

      this.socket.on("disconnect", (reason) => {
        this._state = "disconnected";
        // Emit internal disconnect event for listeners
        this.emitInternal("_disconnect", { reason });
      });

      // Register all event listeners
      this.registerSocketListeners();
    });
  }

  /** Disconnect from the WebSocket server */
  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this._state = "disconnected";
  }

  /** Subscribe to a specific agent's events */
  subscribeAgent(agentId: string): void {
    if (!this.socket?.connected) {
      throw new Error("WebSocket not connected. Call connect() first.");
    }
    this.socket.emit("subscribe:agent", agentId);
  }

  /** Unsubscribe from a specific agent's events */
  unsubscribeAgent(agentId: string): void {
    if (!this.socket?.connected) {
      return;
    }
    this.socket.emit("unsubscribe:agent", agentId);
  }

  /** Add event listener */
  on<E extends WebSocketEventName>(
    event: E,
    callback: (data: WebSocketEventMap[E]) => void
  ): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback as (event: unknown) => void);

    // Return unsubscribe function
    return () => this.off(event, callback);
  }

  /** Remove event listener */
  off<E extends WebSocketEventName>(
    event: E,
    callback: (data: WebSocketEventMap[E]) => void
  ): void {
    this.listeners.get(event)?.delete(callback as (event: unknown) => void);
  }

  /** Listen for connection state changes */
  onStateChange(callback: (state: ConnectionState) => void): () => void {
    return this.on("_stateChange" as WebSocketEventName, callback as (data: unknown) => void);
  }

  /** Listen for disconnect events */
  onDisconnect(callback: (reason: string) => void): () => void {
    return this.on("_disconnect" as WebSocketEventName, (data: unknown) => {
      callback((data as { reason: string }).reason);
    });
  }

  /** Register socket listeners for all events */
  private registerSocketListeners(): void {
    if (!this.socket) return;

    const events: WebSocketEventName[] = [
      "memory:created",
      "memory:updated",
      "memory:deleted",
      "mesh:agent_online",
      "mesh:agent_offline",
      "mesh:message",
      "mesh:task_update",
      "kanban:task_created",
      "kanban:task_moved",
      "kanban:task_completed",
      "project:created",
      "project:updated",
      "project:activity_logged",
      "project:brainstorm_added",
    ];

    for (const event of events) {
      this.socket.on(event, (data: unknown) => {
        this.emitInternal(event, data);
      });
    }
  }

  /** Emit event to internal listeners */
  private emitInternal(event: string, data: unknown): void {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      for (const cb of callbacks) {
        try {
          cb(data);
        } catch (err) {
          console.error(`Error in WebSocket event handler for ${event}:`, err);
        }
      }
    }
  }
}
