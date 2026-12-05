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
const marie = { person: { username: 'marie' } };

/** How the agent ends the action it runs after its first words. */
type Ending = 'result' | 'fail' | 'hold' | 'agent error';

/** Agent that writes, reads the leave balance, then writes again; held, it waits for the stop. */
function actingAgent() {
    const received: RunInput[] = [];
    let ending: Ending = 'result';
    const agUi: AgUiClient = {
        run: async (_endpoint, input, _credentials, signal) => {
            received.push(input);
            const end = ending;
            return (async function* (): AsyncGenerator<RunEvent> {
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
                if (end === 'hold') {
                    await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve()));
                    // As the AG-UI client does, the stop ends the stream on an error event.
                    yield { type: 'RUN_ERROR', message: 'aborted', code: 'abort' };
                    return;
                }
                if (end === 'fail') throw new ChatError('agent_error');
                if (end === 'agent error') {
                    yield { type: 'RUN_ERROR', message: 'The tool broke' };
                    return;
                }
                yield { type: 'TOOL_CALL_RESULT', messageId: 'r1', toolCallId: 'call_1', content: '{"days_left":12}' };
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
            tokens: { agentToken: async () => undefined },
            clock: { now: () => new Date(Date.UTC(2026, 10, 14) + ++tick * 1000) },
            ids: { next: randomUUID }
        };
        chat = { runs: createAgentRuns({ ...deps, agUi: agent.agUi }), conversations: createConversations(deps) };
    });

    const start = (threadId: string, text: string) =>
        chat.runs.run(marie, { agent: 'leave', input: { threadId, runId: randomUUID(), messages: [{ id: randomUUID(), role: 'user', content: text }] } });
    const drain = async (events: AsyncIterable<RunEvent>) => {
        for await (const _ of events);
    };
    const history = (id: string) => chat.conversations.history(marie, id);

    it('keeps the action where it happened, with what the agent sent and got back', async () => {
        const id = randomUUID();
        await drain(await start(id, 'How many days?'));
        const shown = (await history(id)).map(m => (m.action ? `action: ${m.action.tool}` : `${m.role}: ${m.text}`));
        assert.deepEqual(shown, ['user: How many days?', 'assistant: Let me check. ', 'action: read_leave_balance', 'assistant: Twelve days']);
        const action = (await history(id)).find(m => m.action)?.action;
        assert.deepEqual(action, { toolCallId: 'call_1', tool: 'read_leave_balance', input: '{"employee":"marie"}', result: '{"days_left":12}' });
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
    it('keeps the action stopped with the reply, neither done nor failed, and relays no failure', async () => {
        agent.endWith('hold');
        const id = randomUUID();
        const events = await start(id, 'How many days?');
        for await (const event of events) if (event.type === 'TOOL_CALL_END') break;
        await chat.runs.stop(marie, id);
        const rest = [];
        for await (const event of events) rest.push(event.type);
        assert.ok(!rest.includes('RUN_ERROR'), 'the stop is relayed as a failure');
        const action = (await history(id)).find(m => m.action)?.action;
        assert.deepEqual(action, { toolCallId: 'call_1', tool: 'read_leave_balance', input: '{"employee":"marie"}' });
    });
});
