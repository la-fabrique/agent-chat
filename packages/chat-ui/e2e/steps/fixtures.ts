// Fixtures of the chat browser proofs: one page per person (a separate browser context, otherwise Marie's Keycloak
// session would serve Jean), signed in on first use, and the agents of the scenario. Each scenario declares its own
// agents in the agent registry, under a unique name, and removes them at its end: no state leaks from one scenario
// to the next. The agents answer from dev-agent-mock, told how to behave by the scenario. Speech recognition is a
// double, set by the scenario.
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { test as base, createBdd } from 'playwright-bdd';
import { AgentMock, type AgentRun, type Behaviour, type Question } from '../../../dev-test-agent/steps/clients/agent-mock.ts';
import { AgentRegistry } from '../../../dev-test-agent/steps/clients/agent-registry.ts';
import { serviceAccountToken } from '../../../dev-test-agent/steps/clients/oidc.ts';
import { BASE_URL, recordResponses, signIn } from '../chat-page.ts';
import { installSpeechDouble } from '../speech-double.ts';

const env = (name: string, fallback: string) => process.env[name] ?? fallback;
const OIDC_ISSUER = env('OIDC_ISSUER', 'http://keycloak.chat.local:8180/realms/agents');
// Agents are declared as a publisher's pipeline does, with the agent-publisher service account, which holds resource-editor.
const registry = new AgentRegistry(env('AGENT_REGISTRY_URL', 'http://localhost:12121'), () =>
    serviceAccountToken(OIDC_ISSUER, { id: 'agent-publisher', secret: env('AGENT_PUBLISHER_SECRET', 'agent-publisher-dev-secret'), scope: 'agent-registry' })
);
const agentMock = new AgentMock(env('AGENT_MOCK_URL', 'http://localhost:8091'));
// Where the chat reaches the agent: inside the stack, the mock's service name.
const AGENT_HOST = env('AGENT_MOCK_HOST', 'dev-agent-mock');

type OpenPage = (name: string) => Promise<Page>;

export class ChatWorld {
    /** Registry name of each agent of the scenario, by the title the scenario calls it. */
    readonly agents = new Map<string, string>();
    /** Conversations of the scenario, the last one started at the end. */
    readonly conversations: string[] = [];
    /** Last message the person sent, read back by the steps that depend on it. */
    lastSent: string | undefined;
    /** Titles of the agents the last message named after an @, in the order the scenario names them. */
    lastNamed: string[] = [];
    /** Bytes of the last file the person downloaded. */
    downloaded: Buffer | undefined;
    /** The tab the person's last click on a link opened. */
    openedTab: Promise<Page> | undefined;
    private readonly open: OpenPage;
    /** What the scenario changed beyond itself (a person's preferences follow her account), put back at its end. */
    private readonly undos: (() => Promise<void>)[] = [];

    constructor(open: OpenPage) {
        this.open = open;
    }

    /** Page of this person, signed in on first use: some backgrounds do not sign Marie in before her first action. */
    page(name: string): Promise<Page> {
        return this.open(name);
    }

    agentId(title: string): string {
        const id = this.agents.get(title);
        if (!id) throw new Error(`the "${title}" agent was not declared in this scenario`);
        return id;
    }

    get conversation(): string {
        const id = this.conversations.at(-1);
        if (!id) throw new Error('no conversation in this scenario');
        return id;
    }

    /** With an opening message, the agent speaks first; with groups, it is meant for their members only. */
    async deployAgent(title: string, options: { description?: string; openingMessage?: string; groups?: string[] } = {}): Promise<void> {
        const name = `${title.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}-${randomUUID().slice(0, 8)}`;
        this.agents.set(title, name);
        await registry.deploy({ name, title, host: AGENT_HOST, ...options });
        await agentMock.behave(name, 'reply');
    }

    behave(title: string, behaviour: Behaviour, question?: Question): Promise<void> {
        return agentMock.behave(this.agentId(title), behaviour, undefined, question);
    }

    /** The agent refuses the chat's calls: it asks for a token the chat does not have. */
    unreachable(title: string): Promise<void> {
        return agentMock.behave(this.agentId(title), 'reply', randomUUID());
    }

    /** The runs the agent received, oldest first. */
    runsOf(title: string): Promise<AgentRun[]> {
        return agentMock.runs(this.agentId(title));
    }

    atEnd(undo: () => Promise<void>): void {
        this.undos.push(undo);
    }

    /** While the pages are still open: an undo may go through them. */
    async cleanUp(): Promise<void> {
        for (const undo of this.undos.reverse()) await undo();
        await Promise.all([...this.agents.values()].map(name => registry.remove(name)));
    }
}

type Fixtures = { chat: ChatWorld };

export const test = base.extend<Fixtures>({
    chat: async ({ browser }, use) => {
        const contexts: Awaited<ReturnType<typeof browser.newContext>>[] = [];
        const pages = new Map<string, Page>();
        const open: OpenPage = async name => {
            const existing = pages.get(name);
            if (existing) return existing;
            const context = await browser.newContext({ baseURL: BASE_URL, locale: 'en-US', viewport: { width: 1280, height: 900 } });
            contexts.push(context);
            await context.addInitScript(recordResponses);
            await installSpeechDouble(context);
            const page = await context.newPage();
            await page.goto('/');
            await signIn(page, name.toLowerCase());
            pages.set(name, page);
            return page;
        };
        const world = new ChatWorld(open);
        await use(world);
        await world.cleanUp();
        for (const context of contexts) await context.close();
    }
});

export const { Given, When, Then } = createBdd(test);
