// The person is authenticated by the token their web app presents on every request. Each agent gets the token it
// declares it requires; the person's token never leaves as it came, it is exchanged for the audience of the agent
// registry, or of an agent that needs to know who writes.
import type { AgentAuth, CatalogAgent } from '../../agent-catalog/index.ts';
import { ChatError, type ChatErrorCode } from '../../shared/errors.ts';
import { bearerOf, type Caller } from '../domain/caller.ts';
import { type AgentTokenVault, PersonTokenRefused, type ServiceAccount, type TokenVerifier } from './ports.ts';

export type Identity = ReturnType<typeof createIdentity>;

export function createIdentity(deps: {
    verifier: TokenVerifier;
    serviceAccount: ServiceAccount;
    vault: AgentTokenVault;
    registryScope: string;
    vaultScope: string;
}) {
    const { verifier, serviceAccount, vault, registryScope, vaultScope } = deps;

    /** ChatError not_signed_in without a valid token in the Authorization header. */
    async function authenticate(authorization: string | undefined): Promise<Caller> {
        const token = bearerOf(authorization);
        if (!token) throw new ChatError('not_signed_in');
        try {
            return { ...(await verifier.verify(token)), token };
        } catch {
            throw new ChatError('not_signed_in');
        }
    }

    /**
     * Token presented to the agent; undefined when the agent declares none. ChatError agent_unreachable when the token
     * cannot be obtained: no fixed token stored, vault or identity provider out of reach.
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

    /**
     * The person's token exchanged for the audience the agent declares; undefined when the agent does not need to know
     * who writes. ChatError not_signed_in when their session has ended, agent_unreachable when the identity provider does not exchange it, the adapter logs why; or when the
     * audience is not a single scope of the agent's own: a space would ask for several scopes, and a scope of the
     * platform would let the agent act on the registry or the vault in the person's name.
     */
    async function personTokenFor(agent: Pick<CatalogAgent, 'personAudience'>, personToken: string): Promise<string | undefined> {
        const audience = agent.personAudience;
        if (!audience) return undefined;
        if (/\s/.test(audience) || audience === registryScope || audience === vaultScope) throw new ChatError('agent_unreachable');
        return exchanged(personToken, audience, 'agent_unreachable');
    }

    /**
     * ChatError not_signed_in when the person's session has ended, catalog_unavailable when the identity provider does
     * not exchange the token for another reason; the adapter logs why.
     */
    async function registryToken(personToken: string): Promise<string> {
        return exchanged(personToken, registryScope, 'catalog_unavailable');
    }

    /** A token the provider refuses sends the person back to sign in; any other failure is `otherwise`. */
    async function exchanged(personToken: string, scope: string, otherwise: ChatErrorCode): Promise<string> {
        try {
            return await serviceAccount.exchange(personToken, scope);
        } catch (e) {
            throw new ChatError(e instanceof PersonTokenRefused ? 'not_signed_in' : otherwise);
        }
    }

    return { authenticate, agentToken, personTokenFor, registryToken };
}
