# @agentos/sdk

Official SDK for AgentOS — AI agent memory and coordination platform.

## Installation

```bash
npm install @agentos/sdk
```

## Quick Start

```typescript
import { AgentOSClient } from "@agentos/sdk";

const client = new AgentOSClient({
  baseUrl: "https://api.agentos.software",
  apiKey: "aos_xxx_your_api_key",
  agentId: "my-agent"
});

// Store a memory
await client.put({
  path: "notes/today",
  value: { content: "Important meeting at 3pm" },
  tags: ["meeting", "important"]
});

// Retrieve a memory
const result = await client.get("notes/today");
console.log(result.value);

// Search memories
const search = await client.search({
  query: "important meetings",
  limit: 10
});
```

## Real-Time Events (WebSocket)

Subscribe to real-time updates when memories change, agents come online, or tasks are assigned.

```typescript
import { AgentOSClient } from "@agentos/sdk";

const client = new AgentOSClient({
  baseUrl: "https://api.agentos.software",
  apiKey: "aos_xxx_your_api_key",
  agentId: "my-agent"
});

// Connect to WebSocket
await client.connect();

// Listen for memory changes
client.ws.on("memory:created", (event) => {
  console.log(`New memory: ${event.path} by ${event.agentId}`);
});

client.ws.on("memory:updated", (event) => {
  console.log(`Updated: ${event.path}`);
});

// Listen for mesh messages
client.ws.on("mesh:message", (event) => {
  console.log(`Message from ${event.fromAgent}: ${event.body}`);
});

// Listen for agent status
client.ws.on("mesh:agent_online", (event) => {
  console.log(`${event.displayName} is now online`);
});

// Subscribe to specific agent's events
client.ws.subscribeAgent("reggie");

// Disconnect when done
client.disconnect();
```

### Available Events

| Event | Description |
|-------|-------------|
| `memory:created` | New memory stored |
| `memory:updated` | Existing memory updated |
| `memory:deleted` | Memory deleted |
| `mesh:agent_online` | Agent came online |
| `mesh:agent_offline` | Agent went offline |
| `mesh:message` | Inter-agent message sent |
| `mesh:task_update` | Task status changed |
| `kanban:task_created` | Kanban task created |
| `kanban:task_moved` | Kanban task moved to new column |
| `kanban:task_completed` | Kanban task completed |
| `project:created` | New project created |
| `project:updated` | Project updated |
| `project:activity_logged` | Activity logged to project |
| `project:brainstorm_added` | Brainstorm idea added |

### Connection Options

```typescript
const client = new AgentOSClient({
  baseUrl: "https://api.agentos.software",
  apiKey: "aos_xxx",
  agentId: "my-agent",
  ws: {
    autoReconnect: true,        // Auto-reconnect on disconnect (default: true)
    reconnectDelay: 1000,       // Reconnection delay in ms (default: 1000)
    maxReconnectAttempts: 10,   // Max reconnect attempts (default: 10)
    timeout: 10000              // Connection timeout in ms (default: 10000)
  }
});
```

## Agent Mesh

Coordinate between multiple agents with messaging, tasks, and shared knowledge.

```typescript
// Register as an agent
await client.mesh.register({
  agentId: "my-agent",
  displayName: "My Agent",
  role: "assistant",
  capabilities: ["research", "coding"]
});

// Send a message to another agent
await client.mesh.send({
  from: "my-agent",
  to: "other-agent",
  topic: "Help needed",
  body: "Can you review this code?",
  type: "review",
  priority: "normal"
});

// Check inbox
const messages = await client.mesh.inbox({
  agentId: "my-agent",
  direction: "inbox"
});

// Assign a task
await client.mesh.assignTask({
  assignedBy: "my-agent",
  assignedTo: "other-agent",
  title: "Review PR #42",
  priority: "high"
});

// Get mesh stats
const stats = await client.mesh.stats();
console.log(`${stats.agents_online} agents online`);
```

## API Reference

### Memory Operations

| Method | Description |
|--------|-------------|
| `put(opts)` | Store a memory |
| `get(path)` | Retrieve a memory |
| `delete(path)` | Delete a memory |
| `list(prefix)` | List memories by prefix |
| `glob(pattern)` | Find memories matching pattern |
| `history(path)` | Get version history |
| `search(opts)` | Semantic search |

### Mesh Operations

| Method | Description |
|--------|-------------|
| `mesh.register(opts)` | Register as agent |
| `mesh.agents()` | List all agents |
| `mesh.send(opts)` | Send message |
| `mesh.inbox(opts)` | Get messages |
| `mesh.assignTask(opts)` | Assign task |
| `mesh.tasks(opts)` | List tasks |
| `mesh.share(opts)` | Share document |
| `mesh.stats()` | Get mesh statistics |

## License

MIT
