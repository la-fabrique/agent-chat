import { randomUUID } from 'node:crypto';
import { After, defineParameterType, setDefaultTimeout, setWorldConstructor, World } from '@cucumber/cucumber';
import { AgentMock, type AgentRun, type Behaviour, type Question } from './clients/agent-mock.ts';
import { AgentRegistry, type DeclaredAgent } from './clients/agent-registry.ts';
import { AgentTokens } from './clients/agent-tokens.ts';
import {
    type AgentChoice,
    ChatApi,
    ChatRefusal,
    type Preferences,
    type ReplyEvent,
    type SentFile,
    type StoredMessage,
    type UserMessage
} from './clients/chat-api.ts';
import { KeycloakAdmin } from './clients/keycloak-admin.ts';
import { serviceAccountToken, signIn, type VerifiedClaims, verifiedClaims } from './clients/oidc.ts';

defineParameterType({ name: 'quoted', regexp: /"([^"]+)"/, transformer: (text: string) => text });

// A slow reply is waited for to its end in some scenarios.
setDefaultTimeout(20_000);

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

/** The reply as the person sees it: its events, its text, and the error shown instead or after it. */
export type Reply = { events: ReplyEvent[]; text: string; error?: string };

/** A reply still being written, followed by an open connection. */
type Writing = { conversationId: string; events: AsyncGenerator<ReplyEvent>; connection: AbortController };

export class ScenarioWorld extends World {
    private readonly people = new Map<string, ChatApi>();
    /** Preferences kept with an account the scenario changed, as they were before, restored at its end. */
    private readonly previousPreferences = new Map<ChatApi, Preferences>();
    /** Each scenario declares its own agents, so that no state leaks from one scenario to the next. */
    private readonly agents = new Map<string, string>();
    /** Groups a person was taken out of during the scenario, by username: they are put back at its end. */
    private readonly leftGroups: { username: string; group: string }[] = [];
    /** Fixed token each agent of the scenario requires, by registry name. */
    private readonly fixedTokens = new Map<string, string>();
    /** Title of the agent each conversation of the scenario talks with. */
    private readonly agentOf = new Map<string, string>();
    conversations: string[] = [];
    lastMessage?: UserMessage;
    reply?: Reply;
    refusal?: string;
    previousReply?: string;
    /** Conversations of the list a person opened, by id. */
    listed: string[] = [];
    offered: AgentChoice[] = [];
    reopened: StoredMessage[] = [];
    writing?: Writing;
    /** Files attached to the message being written, not sent yet. */
    attached: SentFile[] = [];
    /** Bytes of the file Marie opened last. */
    openedFile?: Buffer;
    /** What the person dictated, waiting in the message box for them to send it. */
    dictated?: string;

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

    get conversation(): string {
        const id = this.conversations.at(-1);
        if (!id) throw new Error('no conversation in this scenario');
        return id;
    }

    /** Writes and reads the whole reply; a refusal of the chat becomes the reply's error. */
    async write(person: string, title: string, text: string, conversationId: string = randomUUID()): Promise<Reply> {
        return this.send(person, title, { id: randomUUID(), text }, conversationId);
    }

    /** Writes a message with files in a new conversation and reads the whole reply. */
    async writeWithFiles(person: string, title: string, text: string, files: SentFile[]): Promise<Reply> {
        return this.send(person, title, { id: randomUUID(), text, files }, randomUUID());
    }

    /** Title of the agent the conversation talks with. */
    agentOfConversation(conversationId: string): string {
        const title = this.agentOf.get(conversationId);
        if (!title) throw new Error(`conversation ${conversationId} was not started in this scenario`);
        return title;
    }

    /** Writes in a conversation of the scenario, to its agent. */
    async writeIn(person: string, conversationId: string, text: string): Promise<Reply> {
        return this.write(person, this.agentOfConversation(conversationId), text, conversationId);
    }

    /** Opens a conversation without writing, as the web app does for an agent that speaks first. */
    async open(person: string, title: string, conversationId: string = randomUUID()): Promise<Reply> {
        this.started(conversationId, title);
        const chat = await this.chat(person);
        return this.readOrRefusal(() => chat.open(this.agentId(title), conversationId));
    }

    /** Sends the message again, as the web app does to ask for a new reply. */
    resend(person: string, message: UserMessage, conversationId: string): Promise<Reply> {
        return this.send(person, this.agentOfConversation(conversationId), message, conversationId);
    }

    private async send(person: string, title: string, message: UserMessage, conversationId: string): Promise<Reply> {
        this.lastMessage = message;
        this.started(conversationId, title);
        const chat = await this.chat(person);
        return this.readOrRefusal(() => chat.write(this.agentId(title), conversationId, message));
    }

    /** Answers the question of the conversation's agent and reads the rest of the reply. */
    async answer(person: string, conversationId: string, questionId: string, choice: string): Promise<Reply> {
        const chat = await this.chat(person);
        return this.readOrRefusal(() => chat.answer(this.agentId(this.agentOfConversation(conversationId)), conversationId, questionId, choice));
    }

    /** A refusal of the chat becomes the reply's error. */
    private async readOrRefusal(run: () => Promise<AsyncIterable<ReplyEvent>>): Promise<Reply> {
        try {
            this.reply = await readReply(await run());
        } catch (e) {
            if (!(e instanceof ChatRefusal)) throw e;
            this.reply = { events: [], text: '', error: e.code };
        }
        return this.reply;
    }

    /** The agent refuses the chat's calls: it asks for a token the chat does not have. */
    async unreachable(title: string): Promise<void> {
        await agentMock.behave(this.agentId(title), 'reply', randomUUID());
    }

    /** Writes, then returns once the agent is under way (by default, has started its reply), keeping the connection open. */
    async startWriting(person: string, title: string, text: string, isUnderway = (event: ReplyEvent) => event.type === 'TEXT_MESSAGE_CONTENT'): Promise<void> {
        const conversationId = randomUUID();
        const connection = new AbortController();
        this.lastMessage = { id: randomUUID(), text };
        this.started(conversationId, title);
        const events = await (await this.chat(person)).write(this.agentId(title), conversationId, this.lastMessage, connection.signal);
        // Read by hand: leaving a for-await loop would close the connection.
        for (let next = await events.next(); !next.done; next = await events.next()) {
            if (isUnderway(next.value)) break;
        }
        this.writing = { conversationId, events, connection };
    }

    private started(conversationId: string, title: string): void {
        if (!this.conversations.includes(conversationId)) this.conversations.push(conversationId);
        this.agentOf.set(conversationId, title);
    }

    /** Runs an action expected to be refused, and keeps the reason. */
    async attempt(action: () => Promise<unknown>): Promise<void> {
        try {
            await action();
            this.refusal = undefined;
        } catch (e) {
            if (!(e instanceof ChatRefusal)) throw e;
            this.refusal = e.code;
        }
    }

    async cleanUp(): Promise<void> {
        this.writing?.connection.abort();
        await Promise.all([...this.agents.values()].map(name => registry.remove(name)));
        await Promise.all([...this.fixedTokens.keys()].map(name => agentTokens.remove(name)));
        await Promise.all([...this.previousPreferences].map(([chat, previous]) => chat.choose(previous)));
        await Promise.all(this.leftGroups.map(({ username, group }) => keycloakAdmin.addToGroup(username, group)));
    }
}

/** Reads the stream to its end. */
export async function readReply(events: AsyncIterable<ReplyEvent>): Promise<Reply> {
    const reply: Reply = { events: [], text: '' };
    for await (const event of events) {
        reply.events.push(event);
        if (event.type === 'TEXT_MESSAGE_CONTENT' && event.delta) reply.text += event.delta;
        if (event.type === 'RUN_ERROR') reply.error = event.code;
    }
    return reply;
}

setWorldConstructor(ScenarioWorld);

After(async function (this: ScenarioWorld) {
    await this.cleanUp();
});
