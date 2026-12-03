// Read again on every request, so that an agent removed from the source is no longer offered nor reached.
import { ChatError } from '../../shared/errors.ts';
import type { CatalogAgent } from '../domain/catalog.ts';
import type { AgentCatalogSource } from './ports.ts';

export type AgentCatalog = ReturnType<typeof createAgentCatalog>;

export function createAgentCatalog(deps: { source: AgentCatalogSource }) {
    const { source } = deps;

    const list = (): Promise<CatalogAgent[]> => source.list();

    /** ChatError agent_not_offered when the agent is not, or no longer, in the catalog. */
    async function find(agent: string): Promise<CatalogAgent> {
        const found = (await list()).find(a => a.agent === agent);
        if (!found) throw new ChatError('agent_not_offered');
        return found;
    }

    return { list, find };
}
