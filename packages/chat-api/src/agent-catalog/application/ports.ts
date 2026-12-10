import type { CatalogAgent } from '../domain/catalog.ts';

// The agents offered are those the agent registry declares.
export interface AgentCatalogSource {
    /** The agents the token's holder may use. ChatError catalog_unavailable when the source does not answer. */
    list(registryToken: string): Promise<CatalogAgent[]>;
}
