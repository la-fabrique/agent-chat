// The person is authenticated by the token their web app presents on every request, which never leaves the API. Each
// agent gets the token it declares it requires, never the person's.
import type { AgentAuth, CatalogAgent } from '../../agent-catalog/index.ts';
import { ChatError } from '../../shared/errors.ts';
import { bearerOf, type Caller } from '../domain/caller.ts';
import type { AgentTokenVault, ServiceAccount, TokenVerifier } from './ports.ts';

export type Identity = ReturnType<typeof createIdentity>;

export function createIdentity(deps: { verifier: TokenVerifier; serviceAccount: ServiceAccount; vault: AgentTokenVault }) {
    const { verifier, serviceAccount, vault } = deps;

    /** ChatError not_signed_in without a valid token in the Authorization header. */
    async function authenticate(authorization: string | undefined): Promise<Caller> {
        const token = bearerOf(authorization);
        if (!token) throw new ChatError('not_signed_in');
        try {
            return { person: await verifier.verify(token) };
        } catch {
            throw new ChatError('not_signed_in');
        }
    }

    /**
     * Token presented to the agent; undefined when the agent declares none. ChatError agent_unreachable when the token
     * cannot be obtained: no fixed token stored, vault or Keycloak out of reach.
     */
    async function agentToken(agent: Pick<CatalogAgent, 'agent' | 'auth'>): Promise<string | undefined> {
        if (agent.auth.mode === 'none') return undefined;
        // Each adapter logs why it failed.
        const token = await obtain(agent.agent, agent.auth).catch(() => undefined);
        if (!token) throw new ChatError('agent_unreachable');
        return token;
    }

    function obtain(agent: string, auth: Exclude<AgentAuth, { mode: 'none' }>): Promise<string | undefined> {
        // An oidc agent is reached with a token of the chat API's own account, also issued for the agent's audience.
        return auth.mode === 'static' ? vault.fixedToken(agent) : serviceAccount.token(auth.audience);
    }

    return { authenticate, agentToken };
}
