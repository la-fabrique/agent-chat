import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import type { AgentCredentials, AgUiClient, Credentials, RunEvent, RunInput } from '../src/ag-ui-client/index.ts';
import type { CatalogAgent } from '../src/agent-catalog/index.ts';
import { createAgentRuns } from '../src/conversations/application/agent-runs.ts';
import { createConversations } from '../src/conversations/application/conversations.ts';
import type { TokenSource } from '../src/conversations/application/ports.ts';
import { createIdentity } from '../src/identity/application/identity.ts';
import { type AgentTokenVault, PersonTokenRefused, type ServiceAccount, type TokenVerifier } from '../src/identity/application/ports.ts';
import { inMemoryConversations, inMemoryMessages } from './in-memory-stores.ts';

// Simulated authorization server: only "marie-token" is valid, issued for the chat API.
const verifier: TokenVerifier = {
    verify: async token => {
        if (token !== 'marie-token') throw new Error('invalid token');
        return { person: { username: 'marie', name: 'Marie' }, groups: ['hr'] };
    }
};
// The chat API's account: a token per audience asked for; it exchanges only a valid person's token.
const serviceAccount: ServiceAccount = {
    token: async scope => `chat-api-token${scope ? `-for-${scope}` : ''}`,
    exchange: async (personToken, scope) => {
        if (personToken === 'ended-session-token') throw new PersonTokenRefused('exchange refused');
        if (personToken !== 'marie-token') throw new Error('exchange refused');
        return `${personToken}-for-${scope}`;
    }
};
// The vault holds a fixed token for "payroll" only.
const vault: AgentTokenVault = { fixedToken: async agent => (agent === 'payroll' ? 'payroll-secret' : undefined) };
const unreachableVault: AgentTokenVault = {
    fixedToken: async () => {
        throw new Error('vault unreachable');
    }
};

describe('identity', () => {
    const identity = (deps: { vault?: AgentTokenVault } = {}) =>
        createIdentity({ verifier, serviceAccount, vault: deps.vault ?? vault, registryScope: 'agent-registry', vaultScope: 'openbao' });
    it('authenticates the person by the token their web app presents', async () => {
        const caller = await identity().authenticate('Bearer marie-token');
        assert.deepEqual(caller, { person: { username: 'marie', name: 'Marie' }, groups: ['hr'], token: 'marie-token' });
    });
    it("reads the agent registry with the person's token, exchanged for the registry's audience", async () => {
        assert.equal(await identity().registryToken('marie-token'), 'marie-token-for-agent-registry');
    });
    it('reports the catalog unavailable when the token cannot be exchanged', async () => {
        await assert.rejects(identity().registryToken('other-token'), { code: 'catalog_unavailable' });
    });
    it('asks to sign in again when the session of the person has ended', async () => {
        await assert.rejects(identity().registryToken('ended-session-token'), { code: 'not_signed_in' });
        await assert.rejects(identity().personTokenFor({ personAudience: 'leave-api' }, 'ended-session-token'), { code: 'not_signed_in' });
    });
    it('asks to sign in without a token, or with a token the authorization server did not issue for the chat', async () => {
        await assert.rejects(identity().authenticate(undefined), { code: 'not_signed_in' });
        await assert.rejects(identity().authenticate('Basic marie'), { code: 'not_signed_in' });
        await assert.rejects(identity().authenticate('Bearer other-token'), { code: 'not_signed_in' });
    });
    it('presents no token to an agent that requires none', async () => {
        assert.equal(await identity().agentToken({ agent: 'leave', auth: { mode: 'none' } }), undefined);
    });
    it('presents the fixed token stored in the vault for the agent', async () => {
        assert.equal(await identity().agentToken({ agent: 'payroll', auth: { mode: 'static' } }), 'payroll-secret');
    });
    it("presents a token of the chat API's account issued for the agent's audience", async () => {
        assert.equal(await identity().agentToken({ agent: 'expenses', auth: { mode: 'oidc', audience: 'expenses' } }), 'chat-api-token-for-expenses');
    });
    it('presents no person token to an agent that does not need to know who writes', async () => {
        assert.equal(await identity().personTokenFor({}, 'marie-token'), undefined);
    });
    it("presents the person's token exchanged for the audience the agent declares", async () => {
        assert.equal(await identity().personTokenFor({ personAudience: 'leave-api' }, 'marie-token'), 'marie-token-for-leave-api');
    });
    it("does not reach an agent when the person's token cannot be exchanged for its audience", async () => {
        await assert.rejects(identity().personTokenFor({ personAudience: 'leave-api' }, 'other-token'), { code: 'agent_unreachable' });
    });
    it("never exchanges the person's token for several scopes or for a scope of the platform", async () => {
        for (const personAudience of ['leave-api agent-registry', 'agent-registry', 'openbao']) {
            await assert.rejects(identity().personTokenFor({ personAudience }, 'marie-token'), { code: 'agent_unreachable' });
        }
    });
    it('does not reach an agent whose fixed token is missing or the vault out of reach', async () => {
        await assert.rejects(identity().agentToken({ agent: 'leave', auth: { mode: 'static' } }), { code: 'agent_unreachable' });
        await assert.rejects(identity({ vault: unreachableVault }).agentToken({ agent: 'payroll', auth: { mode: 'static' } }), { code: 'agent_unreachable' });
    });
});

describe('conversations', () => {
    const leave: CatalogAgent = {
        agent: 'leave',
        name: 'Leave',
        description: 'Answers questions about your leave',
        agUiUrl: new URL('http://leave:8080/ag-ui'),
        auth: { mode: 'none' }
    };
    const catalog = {
        list: async () => [leave],
        find: async (_token: string, agent: string) => {
            if (agent !== leave.agent) throw Object.assign(new Error('absent'), { code: 'agent_not_offered' });
            return leave;
        }
    };
    /** Agent that starts every run; remembers the token it was given. */
    const tokensSeen: AgentCredentials[] = [];
    const agUi: AgUiClient = {
        run: async (_endpoint: URL, input: RunInput, credentials: Credentials) => {
            tokensSeen.push(await credentials());
            return (async function* (): AsyncGenerator<RunEvent> {
                yield { type: 'RUN_STARTED', threadId: input.threadId, runId: input.runId };
                yield { type: 'RUN_FINISHED', threadId: input.threadId, runId: input.runId };
            })();
        }
    };
    const marie = { person: { username: 'marie', name: 'Marie' }, token: 'marie-token' };
    const jean = { person: { username: 'jean', name: 'Jean' }, token: 'jean-token' };
    let tick = 0;
    const noTokens: TokenSource = { agentToken: async () => undefined, personTokenFor: async () => undefined };
    const build = (tokens: TokenSource = noTokens) => {
        const deps = {
            catalog,
            store: inMemoryConversations(),
            messages: inMemoryMessages(),
            tokens,
            clock: { now: () => new Date(Date.UTC(2026, 10, 14) + ++tick * 1000) },
            ids: { next: randomUUID }
        };
        return { conversations: createConversations(deps), runs: createAgentRuns({ ...deps, agUi }) };
    };
    type Chat = ReturnType<typeof build>;
    /** Marie (or Jean) writes to the agent, in a new conversation or in the given one. */
    const write = async (chat: Chat, caller: typeof marie, text: string, conversationId: string = randomUUID(), agent = 'leave') => {
        const input = { threadId: conversationId, runId: randomUUID(), messages: [{ id: randomUUID(), role: 'user', content: text }] };
        await chat.conversations.addAgent(caller, conversationId, agent);
        for await (const _ of await chat.runs.run(caller, { agent, input, language: 'en' })) {
        }
        return conversationId;
    };
    /** First page of the list, active or archived. */
    const listed = async (chat: Chat, caller: typeof marie, archived = false) => (await chat.conversations.list(caller, { archived })).conversations;

    it('offers the agents of the catalog with their name and description', async () => {
        assert.deepEqual(await build().conversations.agents(marie), [
            { agent: 'leave', name: 'Leave', description: 'Answers questions about your leave', speaksFirst: false }
        ]);
    });
    it('lists the conversation as soon as the agent starts the run, and for its owner only', async () => {
        const chat = build();
        await write(chat, marie, 'Hello');
        assert.equal((await listed(chat, marie)).length, 1);
        assert.equal((await listed(chat, jean)).length, 0);
    });
    it('calls the agent without a token when it requires none', async () => {
        tokensSeen.length = 0;
        await write(build(), marie, 'Hello');
        assert.deepEqual(tokensSeen, [{}]);
    });
    it("sends the person's token, exchanged anew for each run, beside the agent's own token", async () => {
        tokensSeen.length = 0;
        let exchanges = 0;
        const chat = build({ agentToken: async () => 'leave-secret', personTokenFor: async (_agent, token) => `${token}-for-leave-api-${++exchanges}` });
        const id = await write(chat, marie, 'Hello');
        await write(chat, marie, 'And next year?', id);
        assert.deepEqual(tokensSeen, [
            { bearer: 'leave-secret', personToken: 'marie-token-for-leave-api-1' },
            { bearer: 'leave-secret', personToken: 'marie-token-for-leave-api-2' }
        ]);
    });
    it('does not let Jean write in Marie’s conversation', async () => {
        const chat = build();
        const id = await write(chat, marie, 'Hello');
        await assert.rejects(write(chat, jean, 'Hi', id), { code: 'unknown_conversation' });
    });
    it('does not reach an agent missing from the catalog', async () => {
        await assert.rejects(write(build(), marie, 'Hello', randomUUID(), 'payroll'), { code: 'agent_not_offered' });
    });
    it('puts the conversation with the most recent message at the top of the list', async () => {
        const chat = build();
        const oldest = await write(chat, marie, 'Hello');
        const newest = await write(chat, marie, 'Another topic');
        await write(chat, marie, 'And then?', oldest);
        assert.deepEqual(
            (await listed(chat, marie)).map(c => c.id),
            [oldest, newest]
        );
    });
    it('archives a conversation without deleting it, and brings it back when the person writes in it', async () => {
        const chat = build();
        const id = await write(chat, marie, 'Hello');
        await chat.conversations.archive(marie, id);
        assert.equal((await listed(chat, marie)).length, 0);
        assert.deepEqual(
            (await listed(chat, marie, true)).map(c => c.id),
            [id]
        );
        await write(chat, marie, 'And then?', id);
        assert.deepEqual(
            (await listed(chat, marie)).map(c => c.id),
            [id]
        );
        assert.equal((await listed(chat, marie, true)).length, 0);
    });
    it('refuses Jean to archive Marie’s conversation', async () => {
        const chat = build();
        const id = await write(chat, marie, 'Hello');
        await assert.rejects(chat.conversations.archive(jean, id), { code: 'unknown_conversation' });
        assert.equal((await listed(chat, marie)).length, 1);
    });
    it('titles the conversation by the start of the first message, which later ones do not change', async () => {
        const chat = build();
        const id = await write(chat, marie, `  Book   a room ${'x'.repeat(100)}`);
        const [conversation] = await listed(chat, marie);
        assert.equal(conversation?.title, `Book a room ${'x'.repeat(68)}`);
        await write(chat, marie, 'And then?', id);
        assert.equal((await listed(chat, marie))[0]?.title, conversation?.title);
    });
    it('renames the conversation, and brings back the start of the first message with an empty title', async () => {
        const chat = build();
        const id = await write(chat, marie, 'Hello');
        const [conversation] = await listed(chat, marie);
        assert.equal((await chat.conversations.rename(marie, id, ' Trials ')).customTitle, 'Trials');
        assert.equal((await chat.conversations.rename(marie, id, '  ')).customTitle, undefined);
        assert.equal((await listed(chat, marie))[0]?.updatedAt.getTime(), conversation?.updatedAt.getTime());
    });
    it('refuses Jean to rename Marie’s conversation', async () => {
        const chat = build();
        const id = await write(chat, marie, 'Hello');
        await assert.rejects(chat.conversations.rename(jean, id, 'Hijacked'), { code: 'unknown_conversation' });
    });
    it('pages the list, without duplicates when a conversation moves up while scrolling', async () => {
        const chat = build();
        const ids: string[] = [];
        for (let i = 0; i < 5; i++) ids.push(await write(chat, marie, `Topic ${i}`));
        const first = await chat.conversations.list(marie, { archived: false, pageSize: '2' });
        assert.deepEqual(
            first.conversations.map(c => c.title),
            ['Topic 4', 'Topic 3']
        );
        assert.ok(first.nextPageToken);
        await write(chat, marie, 'And then?', ids[0]);
        const second = await chat.conversations.list(marie, { archived: false, pageSize: '2', pageToken: first.nextPageToken });
        assert.deepEqual(
            second.conversations.map(c => c.title),
            ['Topic 2', 'Topic 1']
        );
        // The conversation that moved up is no longer after the cursor: the list stops there, without showing it twice.
        assert.equal(second.nextPageToken, undefined);
    });
    it('refuses Jean Marie’s page token, and the token of the active list among the archived', async () => {
        const chat = build();
        for (let i = 0; i < 2; i++) await write(chat, marie, `Topic ${i}`);
        const { nextPageToken = '' } = await chat.conversations.list(marie, { archived: false, pageSize: '1' });
        await assert.rejects(chat.conversations.list(jean, { archived: false, pageToken: nextPageToken }), { code: 'invalid_page' });
        await assert.rejects(chat.conversations.list(marie, { archived: true, pageToken: nextPageToken }), { code: 'invalid_page' });
    });
});
