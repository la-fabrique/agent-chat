import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import type { AgUiClient, RunEvent, RunInput } from '../src/ag-ui-client/index.ts';
import type { CatalogAgent } from '../src/agent-catalog/index.ts';
import { createAgentRuns } from '../src/conversations/application/agent-runs.ts';
import { createConversations } from '../src/conversations/application/conversations.ts';
import { inMemoryConversations, inMemoryMessages } from './in-memory-stores.ts';

const OPENING = 'Greet the user.';
const agUiUrl = new URL('http://leave:8080/ag-ui');
const leave: CatalogAgent = { agent: 'leave', name: 'Leave', description: '', agUiUrl, auth: { mode: 'none' }, openingMessage: OPENING };
const payroll: CatalogAgent = { agent: 'payroll', name: 'Payroll', description: '', agUiUrl, auth: { mode: 'none' } };
const agents = [leave, payroll];
const catalog = { list: async () => agents, find: async (agent: string) => agents.find(a => a.agent === agent) as CatalogAgent };
const marie = { person: { username: 'marie', locale: 'fr' } };

/** Agent that answers every run with one reply. */
function replyingAgent(reply: string) {
    const received: RunInput[] = [];
    const agUi: AgUiClient = {
        run: async (_endpoint, input) => {
            received.push(input);
            return (async function* (): AsyncGenerator<RunEvent> {
                const messageId = randomUUID();
                yield { type: 'RUN_STARTED', threadId: input.threadId, runId: input.runId };
                yield { type: 'TEXT_MESSAGE_START', messageId, role: 'assistant' };
                yield { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: reply };
                yield { type: 'TEXT_MESSAGE_END', messageId };
                yield { type: 'RUN_FINISHED', threadId: input.threadId, runId: input.runId };
            })();
        }
    };
    return { agUi, received };
}

describe('an agent that speaks first', () => {
    let agent: ReturnType<typeof replyingAgent>;
    let chat: { runs: ReturnType<typeof createAgentRuns>; conversations: ReturnType<typeof createConversations> };
    beforeEach(() => {
        agent = replyingAgent('Hello Marie');
        let tick = 0;
        const deps = {
            catalog,
            store: inMemoryConversations(),
            messages: inMemoryMessages(),
            tokens: { agentToken: async () => undefined },
            clock: { now: () => new Date(Date.UTC(2026, 11, 8) + ++tick * 1000) },
            ids: { next: randomUUID }
        };
        chat = { runs: createAgentRuns({ ...deps, agUi: agent.agUi }), conversations: createConversations(deps) };
    });

    const run = async (agentId: string, threadId: string, messages: { id: string; role: string; content: string }[] = []) => {
        for await (const _event of await chat.runs.run(marie, { agent: agentId, input: { threadId, runId: randomUUID(), messages } })) {
            // read to the end
        }
    };
    const write = (threadId: string, text: string) => run('leave', threadId, [{ id: randomUUID(), role: 'user', content: text }]);
    const listed = async () => (await chat.conversations.list(marie, { archived: false })).conversations;

    it('tells the web app which agents speak first, without their opening message', async () => {
        assert.deepEqual(await chat.conversations.agents(), [
            { agent: 'leave', name: 'Leave', description: '', speaksFirst: true },
            { agent: 'payroll', name: 'Payroll', description: '', speaksFirst: false }
        ]);
    });
    it('sends the agent only its opening message, with the language of the person', async () => {
        await run('leave', randomUUID());
        assert.deepEqual(
            agent.received[0]?.messages.map(m => [m.role, m.content]),
            [['user', `${OPENING}\n\nThe user's language is: fr`]]
        );
    });
    it('shows the greeting without the opening message, and keeps it out of the list until the person writes', async () => {
        const id = randomUUID();
        await run('leave', id);
        assert.deepEqual(
            (await chat.conversations.history(marie, id)).map(m => [m.role, m.text]),
            [['assistant', 'Hello Marie']]
        );
        assert.deepEqual(await listed(), []);
        await write(id, 'How many days?');
        assert.deepEqual(
            (await listed()).map(c => [c.id, c.title]),
            [[id, 'How many days?']]
        );
    });
    it('sends the opening message again with the next messages', async () => {
        const id = randomUUID();
        await run('leave', id);
        await write(id, 'How many days?');
        assert.deepEqual(
            agent.received[1]?.messages.map(m => m.role),
            ['user', 'assistant', 'user']
        );
    });
    it('does not open a conversation again, nor one with an agent that does not speak first', async () => {
        const id = randomUUID();
        await run('leave', id);
        await assert.rejects(run('leave', id), { code: 'invalid_run' });
        await assert.rejects(run('payroll', randomUUID()), { code: 'invalid_run' });
        assert.equal(agent.received.length, 1);
    });
});
