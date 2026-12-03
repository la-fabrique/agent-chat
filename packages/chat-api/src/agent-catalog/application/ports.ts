import type { CatalogAgent } from '../domain/catalog.ts';

// The agents offered are those the agent registry declares.
export interface AgentCatalogSource {
    /** ChatError catalog_unavailable when the source does not answer. */
    list(): Promise<CatalogAgent[]>;
}
