// Public API of the agent-catalog module: the agents the chat offers.

export { AgentRegistryCatalog } from './adapters/agent-registry-catalog.ts';
export { type AgentCatalog, createAgentCatalog } from './application/agent-catalog.ts';
export type { AgentCatalogSource } from './application/ports.ts';
export type { AgentAuth, CatalogAgent } from './domain/catalog.ts';
