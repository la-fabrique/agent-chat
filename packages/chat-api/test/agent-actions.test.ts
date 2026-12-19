import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import type { AgUiClient, RunEvent, RunInput } from '../src/ag-ui-client/index.ts';
import type { CatalogAgent } from '../src/agent-catalog/index.ts';
import { createAgentRuns } from '../src/conversations/application/agent-runs.ts';
import { createConversations } from '../src/conversations/application/conversations.ts';
import { ChatError } from '../src/shared/errors.ts';
import { inMemoryConversations, inMemoryMessages } from './in-memory-stores.ts';

const leave: CatalogAgent = { agent: 'leave', name: 'Leave', description: '', agUiUrl: new URL('http://leave:8080/ag-ui'), auth: { mode: 'none' } };
const catalog = { list: async () => [leave], find: async () => leave };
const marie = { person: { username: 'marie', name: 'Marie' }, token: 'marie-token' };

/** How the agent ends the action it runs after its first words. */
type Ending = 'result' | 'no result' | 'fail' | 'hold' | 'agent error' | 'agent error once stopped' | 'around one message';

/** Agent that writes, reads the leave balance, then writes again; held, it waits for the stop. */
function actingAgent() {
    const received: RunInput[] = [];
    let ending: Ending = 'result';
    const agUi: AgUiClient = {
        run: async (_endpoint, input, _credentials, signal) => {
            received.push(input);
            const end = ending;
            return (async function* (): AsyncGenerator<RunEvent> {
                if (end === 'around one message') {
                    // The protocol lets an agent run an action in the middle of a message it writes.
                    yield { type: 'RUN_STARTED', threadId: input.threadId, runId: input.runId };
                    yield { type: 'TEXT_MESSAGE_START', messageId: 'm1', role: 'assistant' };
                    yield { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: 'Let me check. ' };
                    yield { type: 'TOOL_CALL_START', toolCallId: 'call_1', toolCallName: 'read_leave_balance' };
                    yield { type: 'TOOL_CALL_END', toolCallId: 'call_1' };
                    yield { type: 'TOOL_CALL_RESULT', messageId: 'r1', toolCallId: 'call_1', content: '{"days_left":12}' };
                    yield { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: 'Twelve days' };
                    yield { type: 'TEXT_MESSAGE_END', messageId: 'm1' };
                    yield { type: 'RUN_FINISHED', threadId: input.threadId, runId: input.runId };
                    return;
                }
                const text = (messageId: string, delta: string): RunEvent[] => [
                    { type: 'TEXT_MESSAGE_START', messageId, role: 'assistant' },
                    { type: 'TEXT_MESSAGE_CONTENT', messageId, delta },
                    { type: 'TEXT_MESSAGE_END', messageId }
                ];
                yield { type: 'RUN_STARTED', threadId: input.threadId, runId: input.runId };
                yield* text('m1', 'Let me check. ');
                yield { type: 'TOOL_CALL_START', toolCallId: 'call_1', toolCallName: 'read_leave_balance' };
                yield { type: 'TOOL_CALL_ARGS', toolCallId: 'call_1', delta: '{"employee"' };
                yield { type: 'TOOL_CALL_ARGS', toolCallId: 'call_1', delta: ':"marie"}' };
                yield { type: 'TOOL_CALL_END', toolCallId: 'call_1' };
                if (end === 'hold' || end === 'agent error once stopped') {
                    await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve()));
                    // As the AG-UI client does, the stop ends the stream on an error event, unless the agent's comes first.
                    yield end === 'hold' ? { type: 'RUN_ERROR', message: 'aborted', code: 'abort' } : { type: 'RUN_ERROR', message: 'The tool broke' };
                    return;
                }
                if (end === 'fail') throw new ChatError('agent_error');
                if (end === 'agent error') {
                    yield { type: 'RUN_ERROR', message: 'The tool broke' };
                    return;
                }
                if (end === 'result') yield { type: 'TOOL_CALL_RESULT', messageId: 'r1', toolCallId: 'call_1', content: '{"days_left":12}' };
                yield* text('m2', 'Twelve days');
                yield { type: 'RUN_FINISHED', threadId: input.threadId, runId: input.runId };
            })();
        }
    };
    return { agUi, received, endWith: (next: Ending) => (ending = next) };
}

describe('actions of the agent', () => {
    let agent: ReturnType<typeof actingAgent>;
    let chat: { runs: ReturnType<typeof createAgentRuns>; conversations: ReturnType<typeof createConversations> };
    beforeEach(() => {
        agent = actingAgent();
        let tick = 0;
        const deps = {
            catalog,
            store: inMemoryConversations(),
            messages: inMemoryMessages(),
            tokens: { agentToken: async () => undefined, personTokenFor: async () => undefined },
            clock: { now: () => new Date(Date.UTC(2026, 10, 14) + ++tick * 1000) },
            ids: { next: randomUUID }
        };
        chat = { runs: createAgentRuns({ ...deps, agUi: agent.agUi }), conversations: createConversations(deps) };
    });

    const start = async (threadId: string, text: string) => {
        await chat.conversations.addAgent(marie, threadId, 'leave');
        return chat.runs.run(marie, {
            agent: 'leave',
            language: 'en',
            input: { threadId, runId: randomUUID(), messages: [{ id: randomUUID(), role: 'user', content: text }] }
        });
    };
    const drain = async (events: AsyncIterable<RunEvent>) => {
        for await (const _ of events);
    };
    const history = (id: string) => chat.conversations.history(marie, id);
    // Read by hand: breaking out of a for-await would close the stream before the rest is read.
    const readUntil = async (events: AsyncGenerator<RunEvent>, type: string) => {
        for (let next = await events.next(); !next.done && next.value.type !== type; next = await events.next());
    };

    it('keeps the action where it happened, with what the agent sent and got back', async () => {
        const id = randomUUID();
        await drain(await start(id, 'How many days?'));
        const shown = (await history(id)).map(m => (m.action ? `action: ${m.action.tool}` : `${m.role}: ${m.text}`));
        assert.deepEqual(shown, ['user: How many days?', 'assistant: Let me check. ', 'action: read_leave_balance', 'assistant: Twelve days']);
        const action = (await history(id)).find(m => m.action)?.action;
        assert.deepEqual(action, { toolCallId: 'call_1', tool: 'read_leave_balance', input: '{"employee":"marie"}', result: '{"days_left":12}' });
    });
    it('keeps what the agent wrote after an action after it, even within one message', async () => {
        agent.endWith('around one message');
        const id = randomUUID();
        await drain(await start(id, 'How many days?'));
        const shown = (await history(id)).map(m => (m.action ? `action: ${m.action.tool}` : `${m.role}: ${m.text}`));
        assert.deepEqual(shown, ['user: How many days?', 'assistant: Let me check. ', 'action: read_leave_balance', 'assistant: Twelve days']);
        // Derived the same way by the web app, which finds it again when it follows the reply anew.
        assert.equal((await history(id)).at(-1)?.id, 'leave:m1~call_1');
    });
    it('never sends the action back to the agent', async () => {
        const id = randomUUID();
        await drain(await start(id, 'How many days?'));
        await drain(await start(id, 'Thanks'));
        assert.deepEqual(
            agent.received[1]?.messages.map(m => m.content),
            ['How many days?', 'Let me check. ', 'Twelve days', 'Thanks']
        );
    });
    it('marks the action without result as failed when the reply fails', async () => {
        for (const ending of ['fail', 'agent error'] as const) {
            agent.endWith(ending);
            const id = randomUUID();
            await drain(await start(id, 'How many days?'));
            const action = (await history(id)).find(m => m.action)?.action;
            assert.deepEqual(action, { toolCallId: 'call_1', tool: 'read_leave_balance', input: '{"employee":"marie"}', failed: true }, ending);
        }
    });
    it('keeps the action without result as finished when the reply finishes', async () => {
        agent.endWith('no result');
        const id = randomUUID();
        await drain(await start(id, 'How many days?'));
        const action = (await history(id)).find(m => m.action)?.action;
        assert.deepEqual(action, { toolCallId: 'call_1', tool: 'read_leave_balance', input: '{"employee":"marie"}', finished: true });
    });
    it("relays and keeps the agent's own failure even when it comes once the reply is stopped", async () => {
        agent.endWith('agent error once stopped');
        const id = randomUUID();
        const events = await start(id, 'How many days?');
        await readUntil(events, 'TOOL_CALL_END');
        await chat.runs.stop(marie, { conversationId: id, agent: 'leave' });
        const rest = [];
        for await (const event of events) rest.push(event.type);
        assert.ok(rest.includes('RUN_ERROR'), "the agent's failure is not relayed");
        const action = (await history(id)).find(m => m.action)?.action;
        assert.deepEqual(action, { toolCallId: 'call_1', tool: 'read_leave_balance', input: '{"employee":"marie"}', failed: true });
    });
    it('keeps the action stopped with the reply, neither done nor failed, and relays no failure', async () => {
        agent.endWith('hold');
        const id = randomUUID();
        const events = await start(id, 'How many days?');
        await readUntil(events, 'TOOL_CALL_END');
        await chat.runs.stop(marie, { conversationId: id, agent: 'leave' });
        const rest = [];
        for await (const event of events) rest.push(event.type);
        assert.ok(!rest.includes('RUN_ERROR'), 'the stop is relayed as a failure');
        const action = (await history(id)).find(m => m.action)?.action;
        assert.deepEqual(action, { toolCallId: 'call_1', tool: 'read_leave_balance', input: '{"employee":"marie"}' });
    });
});
