import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import type { AgUiClient, RunEvent, RunInput, RunMessage } from '../src/ag-ui-client/index.ts';
import type { CatalogAgent } from '../src/agent-catalog/index.ts';
import { createAgentRuns } from '../src/conversations/application/agent-runs.ts';
import { createConversations } from '../src/conversations/application/conversations.ts';
import { inMemoryConversations, inMemoryMessages } from './in-memory-stores.ts';

const OPENING = 'Greet the user.';
const agUiUrl = new URL('http://leave:8080/ag-ui');
const leave: CatalogAgent = { agent: 'leave', name: 'Leave', description: '', agUiUrl, auth: { mode: 'none' }, openingMessage: OPENING };
const payroll: CatalogAgent = { agent: 'payroll', name: 'Payroll', description: '', agUiUrl, auth: { mode: 'none' } };
const agents = [leave, payroll];
const catalog = { list: async () => agents, find: async (_token: string, agent: string) => agents.find(a => a.agent === agent) as CatalogAgent };
const marie = { person: { username: 'marie', name: 'Marie' }, token: 'marie-token' };

/** How the agent behaves on its next run: it replies, fails once started, or asks the person a question. */
type Behaviour = 'reply' | 'fail' | 'ask';

const QUESTION = { question: 'Which year?', choices: ['2026', '2027'] };

/** Agent that answers every run with one reply. */
function replyingAgent(reply: string) {
    const received: RunInput[] = [];
    let behaviour: Behaviour = 'reply';
    const agUi: AgUiClient = {
        run: async (_endpoint, input) => {
            received.push(input);
            const next = behaviour;
            return (async function* (): AsyncGenerator<RunEvent> {
                const messageId = randomUUID();
                yield { type: 'RUN_STARTED', threadId: input.threadId, runId: input.runId };
                if (next === 'fail') {
                    yield { type: 'RUN_ERROR', message: 'down' };
                    return;
                }
                if (next === 'ask') {
                    yield { type: 'TOOL_CALL_START', toolCallId: 'call_1', toolCallName: 'ask_person' };
                    yield { type: 'TOOL_CALL_ARGS', toolCallId: 'call_1', delta: JSON.stringify(QUESTION) };
                    yield { type: 'TOOL_CALL_END', toolCallId: 'call_1' };
                    yield { type: 'RUN_FINISHED', threadId: input.threadId, runId: input.runId };
                    return;
                }
                yield { type: 'TEXT_MESSAGE_START', messageId, role: 'assistant' };
                yield { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: reply };
                yield { type: 'TEXT_MESSAGE_END', messageId };
                yield { type: 'RUN_FINISHED', threadId: input.threadId, runId: input.runId };
            })();
        }
    };
    return {
        agUi,
        received,
        behave: (next: Behaviour) => {
            behaviour = next;
        }
    };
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
            tokens: { agentToken: async () => undefined, personTokenFor: async () => undefined },
            clock: { now: () => new Date(Date.UTC(2026, 11, 8) + ++tick * 1000) },
            ids: { next: randomUUID }
        };
        chat = { runs: createAgentRuns({ ...deps, agUi: agent.agUi }), conversations: createConversations(deps) };
    });

    const run = async (agentId: string, threadId: string, messages: RunMessage[] = []) => {
        await chat.conversations.addAgent(marie, threadId, agentId);
        const events = await chat.runs.run(marie, { agent: agentId, input: { threadId, runId: randomUUID(), messages }, language: 'fr' });
        for await (const _event of events);
    };
    const write = (threadId: string, text: string) => run('leave', threadId, [{ id: randomUUID(), role: 'user', content: text }]);
    const listed = async () => (await chat.conversations.list(marie, { archived: false })).conversations;

    it('tells the web app which agents speak first, without their opening message', async () => {
        assert.deepEqual(await chat.conversations.agents(marie), [
            { agent: 'leave', name: 'Leave', description: '', speaksFirst: true },
            { agent: 'payroll', name: 'Payroll', description: '', speaksFirst: false }
        ]);
    });
    it("sends the agent only its opening message, with the language of the person's browser", async () => {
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
    it('takes back a greeting that failed, so that the person is greeted again in a new conversation', async () => {
        const id = randomUUID();
        agent.behave('fail');
        await run('leave', id);
        await assert.rejects(chat.conversations.history(marie, id), { code: 'unknown_conversation' });
    });
    it("lists the conversation once the person answers the question of the agent's greeting, titled by the answer", async () => {
        const id = randomUUID();
        agent.behave('ask');
        await run('leave', id);
        const question = (await chat.conversations.history(marie, id)).find(m => m.question);
        agent.behave('reply');
        await run('leave', id, [{ id: randomUUID(), role: 'tool', toolCallId: question?.id ?? '', content: '2026' }]);
        assert.deepEqual(
            (await listed()).map(c => [c.id, c.title]),
            [[id, '2026']]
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
