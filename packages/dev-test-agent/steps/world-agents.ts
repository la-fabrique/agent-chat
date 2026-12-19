// The people and the agents of a scenario: who signs in, which agents are declared, how they behave, and what the
// scenario must put back at its end.
import { randomUUID } from 'node:crypto';
import { World } from '@cucumber/cucumber';
import { AgentMock, type AgentRun, type Behaviour, type Question } from './clients/agent-mock.ts';
import { AgentRegistry, type DeclaredAgent } from './clients/agent-registry.ts';
import { AgentTokens } from './clients/agent-tokens.ts';
import { ChatApi, type Preferences } from './clients/chat-api.ts';
import { KeycloakAdmin } from './clients/keycloak-admin.ts';
import { serviceAccountToken, signIn, type VerifiedClaims, verifiedClaims } from './clients/oidc.ts';

const env = (name: string, fallback: string) => process.env[name] ?? fallback;
const CHAT_API_URL = env('CHAT_API_URL', 'http://localhost:8400');
const OIDC_ISSUER = env('OIDC_ISSUER', 'http://keycloak.chat.local:8180/realms/agents');
// Agents are declared as a publisher's pipeline does, with the agent-publisher service account, which holds resource-editor.
const registry = new AgentRegistry(env('AGENT_REGISTRY_URL', 'http://localhost:12121'), () =>
    serviceAccountToken(OIDC_ISSUER, { id: 'agent-publisher', secret: env('AGENT_PUBLISHER_SECRET', 'agent-publisher-dev-secret'), scope: 'agent-registry' })
);
// The company's administrator, who changes people's groups.
const keycloakAdmin = new KeycloakAdmin(OIDC_ISSUER, { username: env('KEYCLOAK_ADMIN_USERNAME', 'admin'), password: env('KEYCLOAK_ADMIN_PASSWORD', 'admin') });
const agentMock = new AgentMock(env('AGENT_MOCK_URL', 'http://localhost:8091'));
// An administrator's access to the vault of the fixed agent tokens.
const agentTokens = new AgentTokens(env('OPENBAO_URL', 'http://localhost:8200'), env('OPENBAO_TOKEN', 'dev-agent-tokens-admin'));
// Where the chat reaches the agent: inside the stack, the mock's service name.
const AGENT_HOST = env('AGENT_MOCK_HOST', 'dev-agent-mock');

export class AgentsWorld extends World {
    private readonly people = new Map<string, ChatApi>();
    /** Preferences kept with an account the scenario changed, as they were before, restored at its end. */
    private readonly previousPreferences = new Map<ChatApi, Preferences>();
    /** Each scenario declares its own agents, so that no state leaks from one scenario to the next. */
    private readonly agents = new Map<string, string>();
    /** Groups a person was taken out of during the scenario, by username: they are put back at its end. */
    private readonly leftGroups: { username: string; group: string }[] = [];
    /** Fixed token each agent of the scenario requires, by registry name. */
    private readonly fixedTokens = new Map<string, string>();
    /** The person who signed in last: "she" or "he" of the next step. */
    person?: string;

    /** Signs the person in on first use; their password is their name. */
    async chat(person: string): Promise<ChatApi> {
        const known = this.people.get(person);
        if (known) return known;
        const username = person.toLowerCase();
        const chat = new ChatApi(CHAT_API_URL, await signIn(OIDC_ISSUER, username, username));
        this.people.set(person, chat);
        return chat;
    }

    /** Preferences follow the account, beyond the scenario: the scenario puts back what it found. */
    async choose(person: string, preferences: Preferences): Promise<void> {
        const chat = await this.chat(person);
        if (!this.previousPreferences.has(chat)) this.previousPreferences.set(chat, await chat.preferences());
        await chat.choose(preferences);
    }

    signOut(person: string): void {
        this.people.delete(person);
    }

    isDeclared(title: string): boolean {
        return this.agents.has(title);
    }

    /** The registry name of the agent the scenario calls by this title. */
    agentId(title: string): string {
        const id = this.agents.get(title);
        if (!id) throw new Error(`the "${title}" agent was not declared in this scenario`);
        return id;
    }

    /**
     * Declares the agent in the registry, deployed or not. With a fixed token, the agent requires it, and the token is
     * stored in the vault or missing from it.
     */
    async declareAgent(
        title: string,
        options: {
            deployed?: 'ready' | 'not ready';
            titled?: boolean;
            description?: string;
            fixedToken?: 'stored' | 'missing';
            openingMessage?: string;
            groups?: string[];
            personAudience?: string;
        } = {}
    ): Promise<string> {
        const name = options.titled === false ? title : `${title.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}-${randomUUID().slice(0, 8)}`;
        this.agents.set(title, name);
        const agent: DeclaredAgent = {
            name,
            ...(options.titled === false ? {} : { title }),
            description: options.description,
            openingMessage: options.openingMessage,
            groups: options.groups,
            personAudience: options.personAudience,
            ...(options.fixedToken ? { auth: 'static' } : {})
        };
        if (options.fixedToken) await this.requireFixedToken(name, options.fixedToken);
        if (!options.deployed) await registry.declare(agent);
        else await registry.deploy({ ...agent, host: options.deployed === 'ready' ? AGENT_HOST : undefined });
        await agentMock.behave(name, 'reply', this.fixedTokens.get(name));
        return name;
    }

    private async requireFixedToken(name: string, fixedToken: 'stored' | 'missing'): Promise<void> {
        const token = randomUUID();
        this.fixedTokens.set(name, token);
        if (fixedToken === 'stored') await agentTokens.store(name, token);
    }

    async behave(title: string, behaviour: Behaviour, question?: Question): Promise<void> {
        const name = this.agentId(title);
        await agentMock.behave(name, behaviour, this.fixedTokens.get(name), question);
    }

    /** The runs the agent received, oldest first. */
    async runsOf(title: string): Promise<AgentRun[]> {
        return agentMock.runs(this.agentId(title));
    }

    /** The person's token checked as the agent's tool would check it: signed and issued by the company's accounts. */
    checkedPersonToken(token: string): Promise<VerifiedClaims> {
        return verifiedClaims(OIDC_ISSUER, token);
    }

    /** The subject the company's accounts give the person in every token. */
    subjectOf(person: string): Promise<string> {
        return keycloakAdmin.userId(person.toLowerCase());
    }

    /** Group membership follows the account, beyond the scenario: the scenario puts it back. */
    async removeFromGroup(person: string, group: string): Promise<void> {
        const username = person.toLowerCase();
        await keycloakAdmin.removeFromGroup(username, group);
        this.leftGroups.push({ username, group });
    }

    async undeploy(title: string): Promise<void> {
        await registry.undeploy(this.agentId(title));
    }

    /** The agent refuses the chat's calls: it asks for a token the chat does not have. */
    async unreachable(title: string): Promise<void> {
        await agentMock.behave(this.agentId(title), 'reply', randomUUID());
    }

    async cleanUp(): Promise<void> {
        await Promise.all([...this.agents.values()].map(name => registry.remove(name)));
        await Promise.all([...this.fixedTokens.keys()].map(name => agentTokens.remove(name)));
        await Promise.all([...this.previousPreferences].map(([chat, previous]) => chat.choose(previous)));
        await Promise.all(this.leftGroups.map(({ username, group }) => keycloakAdmin.addToGroup(username, group)));
    }
}
