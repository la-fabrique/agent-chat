// An agent is offered when the registry declares it with an AG-UI endpoint and a ready deployment gives the address
// where it answers. The registry identifies a resource by namespace, name and tag: a deployment targets one tag of
// an agent, the literal "latest" when it names none.

/** How the chat authenticates to the agent, as the agent declares it. */
export type AgentAuth = { mode: 'none' } | { mode: 'static' } | { mode: 'oidc'; audience: string };

/**
 * Agent offered by the chat: its identifier, the name and description shown, where and how to reach it, the audience of
 * the person's token it gets when it needs to know who writes, and the message the chat sends it to open a
 * conversation, when it speaks first.
 */
export type CatalogAgent = {
    agent: string;
    name: string;
    description: string;
    agUiUrl: URL;
    auth: AgentAuth;
    personAudience?: string;
    openingMessage?: string;
};

export type ResourceRef = { namespace: string; name: string; tag: string };

export type DeclaredAgent = {
    ref: ResourceRef;
    title: string;
    description: string;
    speaksAgUi: boolean;
    auth: AgentAuth;
    personAudience?: string;
    openingMessage?: string;
};

export type AgentDeployment = { target: ResourceRef; ready: boolean; agUiUrl: URL | undefined };

const DEFAULT_NAMESPACE = 'default';
const DEFAULT_TAG = 'latest';

export const refOf = (namespace: string | undefined, name: string, tag: string | undefined): ResourceRef => ({
    namespace: namespace || DEFAULT_NAMESPACE,
    name,
    tag: tag || DEFAULT_TAG
});

const sameRef = (a: ResourceRef, b: ResourceRef): boolean => a.namespace === b.namespace && a.name === b.name && a.tag === b.tag;

/** The chat names an agent by its registry name: the first offered deployment of a name wins. */
export function offeredAgents(declared: DeclaredAgent[], deployments: AgentDeployment[]): CatalogAgent[] {
    const offered = new Map<string, CatalogAgent>();
    for (const deployment of deployments) {
        const { agUiUrl } = deployment;
        if (!deployment.ready || !agUiUrl || offered.has(deployment.target.name)) continue;
        const agent = declared.find(a => a.speaksAgUi && sameRef(a.ref, deployment.target));
        if (!agent) continue;
        offered.set(agent.ref.name, {
            agent: agent.ref.name,
            name: agent.title || agent.ref.name,
            description: agent.description,
            agUiUrl,
            auth: agent.auth,
            ...(agent.personAudience ? { personAudience: agent.personAudience } : {}),
            ...(agent.openingMessage ? { openingMessage: agent.openingMessage } : {})
        });
    }
    return [...offered.values()];
}
