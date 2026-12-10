// Read again on every request, on behalf of the person, so that an agent removed from the source, or no longer meant
// for them, is no longer offered nor reached.
import { ChatError } from '../../shared/errors.ts';
import type { CatalogAgent } from '../domain/catalog.ts';
import type { AgentCatalogSource } from './ports.ts';

export type AgentCatalog = ReturnType<typeof createAgentCatalog>;

export function createAgentCatalog(deps: { source: AgentCatalogSource; registryToken: (personToken: string) => Promise<string> }) {
    const { source, registryToken } = deps;

    /** The agents the person may use. */
    const list = async (personToken: string): Promise<CatalogAgent[]> => source.list(await registryToken(personToken));

    /** ChatError agent_not_offered when the agent is not, or no longer, in the person's catalog. */
    async function find(personToken: string, agent: string): Promise<CatalogAgent> {
        const found = (await list(personToken)).find(a => a.agent === agent);
        if (!found) throw new ChatError('agent_not_offered');
        return found;
    }

    return { list, find };
}
