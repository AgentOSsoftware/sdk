# Changelog

All notable changes to @agentos/sdk will be documented in this file.

## [0.3.0] - 2026-02-13

### Added
- **Memory Categorization** — 8 standard categories for organizing memories
  - Identity, Knowledge, Memory, Preferences, Projects, Operations, Secrets, Protocols
  - Path structure and tagging guidelines documented
  - Color-coded categories for dashboard visualization

## [0.2.0] - 2026-02-03

### Added
- **WebSocket support** — Real-time event subscriptions via Socket.io
  - `client.connect()` / `client.disconnect()` for WebSocket lifecycle
  - `client.ws.on(event, callback)` for event subscriptions
  - `client.ws.subscribeAgent(agentId)` for agent-specific events
  - 14 event types: memory, mesh, kanban, project events
- **Connection options** — autoReconnect, reconnectDelay, maxReconnectAttempts, timeout
- **Full TypeScript types** for all WebSocket events
- **README documentation** with usage examples

### Changed
- Removed `"private": true` to enable npm publishing
- Added `exports` field for proper ESM support

## [0.1.0] - 2026-01-29

### Added
- Initial release
- Memory operations: put, get, delete, list, glob, history, search
- Mesh client: agents, messages, tasks, shared documents
- Full TypeScript support
