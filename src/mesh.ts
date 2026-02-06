/**
 * AgentOS SDK — Mesh namespace
 * Inter-agent communication, task delegation, shared knowledge
 */

// ── Types ──────────────────────────────────────────────

export type MeshAgent = {
  id: string;
  tenant_id: string;
  agent_id: string;
  display_name: string;
  role: string | null;
  status: "online" | "offline" | "busy";
  capabilities: string[];
  last_seen_at: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type MeshMessage = {
  id: string;
  tenant_id: string;
  from_agent: string;
  to_agent: string;
  topic: string;
  priority: "low" | "normal" | "high" | "urgent";
  message_type: "chat" | "task" | "review" | "research" | "alert" | "sync";
  body: string;
  metadata: Record<string, unknown>;
  status: "sent" | "delivered" | "read" | "archived";
  parent_id: string | null;
  created_at: string;
  read_at: string | null;
};

export type MeshTask = {
  id: string;
  tenant_id: string;
  message_id: string | null;
  assigned_by: string;
  assigned_to: string;
  title: string;
  description: string | null;
  status: "pending" | "in_progress" | "completed" | "failed" | "cancelled";
  priority: "low" | "normal" | "high" | "urgent";
  due_at: string | null;
  completed_at: string | null;
  result: string | null;
  created_at: string;
};

export type MeshSharedDoc = {
  id: string;
  tenant_id: string;
  shared_by: string;
  path: string;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  created_at: string;
  updated_at: string;
};

export type MeshStats = {
  agents: number;
  agents_online: number;
  messages_today: number;
  tasks_active: number;
  tasks_completed: number;
  shared_documents: number;
  unread_messages: number;
};

export type MeshActivityItem = {
  event_type: "message" | "task" | "shared" | "agent";
  id: string;
  agent: string;
  summary: string;
  detail: string;
  created_at: string;
};

// ── Options ────────────────────────────────────────────

export type RegisterOpts = {
  agentId: string;
  displayName: string;
  role?: string;
  status?: "online" | "offline" | "busy";
  capabilities?: string[];
  metadata?: Record<string, unknown>;
};

export type SendMessageOpts = {
  from: string;
  to: string;
  topic: string;
  body: string;
  type?: MeshMessage["message_type"];
  priority?: MeshMessage["priority"];
  metadata?: Record<string, unknown>;
  parentId?: string;
};

export type InboxOpts = {
  agentId: string;
  direction?: "inbox" | "outbox" | "all";
  status?: MeshMessage["status"];
  messageType?: MeshMessage["message_type"];
  since?: string;
  limit?: number;
  offset?: number;
};

export type AssignTaskOpts = {
  assignedBy: string;
  assignedTo: string;
  title: string;
  description?: string;
  priority?: MeshTask["priority"];
  dueAt?: string;
  messageId?: string;
};

export type UpdateTaskOpts = {
  status?: MeshTask["status"];
  result?: string;
};

export type ListTasksOpts = {
  assignedTo?: string;
  assignedBy?: string;
  status?: MeshTask["status"];
  limit?: number;
  offset?: number;
};

export type ShareDocOpts = {
  sharedBy: string;
  path: string;
  title: string;
  content: string;
  tags?: string[];
  pinned?: boolean;
};

export type ListDocsOpts = {
  tag?: string;
  pinned?: boolean;
  limit?: number;
  offset?: number;
};

// ── Mesh Client ────────────────────────────────────────

export class MeshClient {
  private baseUrl: string;
  private apiKey: string;

  constructor(baseUrl: string, apiKey: string) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.apiKey = apiKey;
  }

  private async request<T>(method: string, path: string, body?: unknown, query?: Record<string, string>): Promise<T> {
    let url = `${this.baseUrl}${path}`;
    if (query) {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== "") params.set(k, v);
      }
      const qs = params.toString();
      if (qs) url += `?${qs}`;
    }

    const headers: Record<string, string> = {
      "Authorization": `Bearer ${this.apiKey}`,
    };
    const init: RequestInit = { method, headers };

    if (body) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }

    const res = await fetch(url, init);
    const json = await res.json();
    if (!res.ok) {
      const err = new Error((json as any)?.error?.message || `HTTP ${res.status}`);
      (err as any).statusCode = res.status;
      throw err;
    }
    return json as T;
  }

  // ── Agents ──────────────────────────────────────────

  async register(opts: RegisterOpts): Promise<MeshAgent> {
    const res = await this.request<{ agent: MeshAgent }>("POST", "/v1/mesh/agents/register", {
      agent_id: opts.agentId,
      display_name: opts.displayName,
      role: opts.role,
      status: opts.status ?? "online",
      capabilities: opts.capabilities ?? [],
      metadata: opts.metadata ?? {},
    });
    return res.agent;
  }

  async agents(): Promise<MeshAgent[]> {
    const res = await this.request<{ agents: MeshAgent[] }>("GET", "/v1/mesh/agents");
    return res.agents;
  }

  async removeAgent(agentId: string): Promise<void> {
    await this.request<{ deleted: boolean }>("DELETE", `/v1/mesh/agents/${agentId}`);
  }

  // ── Messages ────────────────────────────────────────

  async send(opts: SendMessageOpts): Promise<MeshMessage> {
    const res = await this.request<{ message: MeshMessage }>("POST", "/v1/mesh/messages", {
      from_agent: opts.from,
      to_agent: opts.to,
      topic: opts.topic,
      body: opts.body,
      message_type: opts.type ?? "chat",
      priority: opts.priority ?? "normal",
      metadata: opts.metadata ?? {},
      parent_id: opts.parentId,
    });
    return res.message;
  }

  async inbox(opts: InboxOpts): Promise<MeshMessage[]> {
    const query: Record<string, string> = {};
    if (opts.agentId) query.agent_id = opts.agentId;
    if (opts.direction) query.direction = opts.direction;
    if (opts.status) query.status = opts.status;
    if (opts.messageType) query.message_type = opts.messageType;
    if (opts.since) query.since = opts.since;
    if (opts.limit) query.limit = String(opts.limit);
    if (opts.offset) query.offset = String(opts.offset);

    const res = await this.request<{ messages: MeshMessage[] }>("GET", "/v1/mesh/messages", undefined, query);
    return res.messages;
  }

  async markRead(messageId: string): Promise<MeshMessage> {
    const res = await this.request<{ message: MeshMessage }>("PATCH", `/v1/mesh/messages/${messageId}`, {
      status: "read",
    });
    return res.message;
  }

  async thread(messageId: string): Promise<MeshMessage[]> {
    const res = await this.request<{ messages: MeshMessage[] }>("GET", `/v1/mesh/messages/thread/${messageId}`);
    return res.messages;
  }

  // ── Tasks ───────────────────────────────────────────

  async assignTask(opts: AssignTaskOpts): Promise<MeshTask> {
    const res = await this.request<{ task: MeshTask }>("POST", "/v1/mesh/tasks", {
      assigned_by: opts.assignedBy,
      assigned_to: opts.assignedTo,
      title: opts.title,
      description: opts.description,
      priority: opts.priority ?? "normal",
      due_at: opts.dueAt,
      message_id: opts.messageId,
    });
    return res.task;
  }

  async updateTask(taskId: string, opts: UpdateTaskOpts): Promise<MeshTask> {
    const res = await this.request<{ task: MeshTask }>("PATCH", `/v1/mesh/tasks/${taskId}`, opts);
    return res.task;
  }

  async tasks(opts?: ListTasksOpts): Promise<MeshTask[]> {
    const query: Record<string, string> = {};
    if (opts?.assignedTo) query.assigned_to = opts.assignedTo;
    if (opts?.assignedBy) query.assigned_by = opts.assignedBy;
    if (opts?.status) query.status = opts.status;
    if (opts?.limit) query.limit = String(opts.limit);
    if (opts?.offset) query.offset = String(opts.offset);

    const res = await this.request<{ tasks: MeshTask[] }>("GET", "/v1/mesh/tasks", undefined, query);
    return res.tasks;
  }

  // ── Shared Knowledge ────────────────────────────────

  async share(opts: ShareDocOpts): Promise<MeshSharedDoc> {
    const res = await this.request<{ document: MeshSharedDoc }>("POST", "/v1/mesh/shared", {
      shared_by: opts.sharedBy,
      path: opts.path,
      title: opts.title,
      content: opts.content,
      tags: opts.tags ?? [],
      pinned: opts.pinned ?? false,
    });
    return res.document;
  }

  async sharedDocs(opts?: ListDocsOpts): Promise<MeshSharedDoc[]> {
    const query: Record<string, string> = {};
    if (opts?.tag) query.tag = opts.tag;
    if (opts?.pinned !== undefined) query.pinned = String(opts.pinned);
    if (opts?.limit) query.limit = String(opts.limit);
    if (opts?.offset) query.offset = String(opts.offset);

    const res = await this.request<{ documents: MeshSharedDoc[] }>("GET", "/v1/mesh/shared", undefined, query);
    return res.documents;
  }

  async getDoc(docId: string): Promise<MeshSharedDoc> {
    const res = await this.request<{ document: MeshSharedDoc }>("GET", `/v1/mesh/shared/${docId}`);
    return res.document;
  }

  async removeDoc(docId: string): Promise<void> {
    await this.request<{ deleted: boolean }>("DELETE", `/v1/mesh/shared/${docId}`);
  }

  // ── Dashboard Aggregates ────────────────────────────

  async stats(): Promise<MeshStats> {
    const res = await this.request<{ stats: MeshStats }>("GET", "/v1/mesh/stats");
    return res.stats;
  }

  async activity(limit?: number): Promise<MeshActivityItem[]> {
    const query: Record<string, string> = {};
    if (limit) query.limit = String(limit);
    const res = await this.request<{ activity: MeshActivityItem[] }>("GET", "/v1/mesh/activity", undefined, query);
    return res.activity;
  }
}
