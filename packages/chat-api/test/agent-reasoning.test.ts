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

const text = (messageId: string, delta: string): RunEvent[] => [
    { type: 'TEXT_MESSAGE_START', messageId, role: 'assistant' },
    { type: 'TEXT_MESSAGE_CONTENT', messageId, delta },
    { type: 'TEXT_MESSAGE_END', messageId }
];

const thinking = (messageId: string, ...deltas: string[]): RunEvent[] => [
    { type: 'REASONING_START', messageId: 'phase' },
    { type: 'REASONING_MESSAGE_START', messageId, role: 'reasoning' },
    ...deltas.map(delta => ({ type: 'REASONING_MESSAGE_CONTENT', messageId, delta }))
];

const thought = (messageId: string, ...deltas: string[]): RunEvent[] => [
    ...thinking(messageId, ...deltas),
    { type: 'REASONING_MESSAGE_END', messageId },
    { type: 'REASONING_END', messageId: 'phase' }
];

/** Agent that plays the events it is given between the start and the end of its run; held, it waits for the stop. */
function thinkingAgent() {
    const received: RunInput[] = [];
    let middle: RunEvent[] = [];
    let ending: 'finish' | 'fail' | 'hold' = 'finish';
    const agUi: AgUiClient = {
        run: async (_endpoint, input, _credentials, signal) => {
            received.push(input);
            const [events, end] = [middle, ending];
            return (async function* (): AsyncGenerator<RunEvent> {
                yield { type: 'RUN_STARTED', threadId: input.threadId, runId: input.runId };
                yield* events;
                if (end === 'hold') {
                    if (!signal.aborted) await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve()));
                    yield { type: 'RUN_ERROR', message: 'aborted', code: 'abort' };
                    return;
                }
                if (end === 'fail') throw new ChatError('agent_error');
                yield { type: 'RUN_FINISHED', threadId: input.threadId, runId: input.runId };
            })();
        }
    };
    return { agUi, received, play: (events: RunEvent[], end: typeof ending = 'finish') => ([middle, ending] = [events, end]) };
}

describe('reasoning of the agent', () => {
    let agent: ReturnType<typeof thinkingAgent>;
    let chat: { runs: ReturnType<typeof createAgentRuns>; conversations: ReturnType<typeof createConversations> };
    beforeEach(() => {
        agent = thinkingAgent();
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

    const start = async (threadId: string, said: string, runId: string = randomUUID()) => {
        await chat.conversations.addAgent(marie, threadId, 'leave');
        return chat.runs.run(marie, {
            agent: 'leave',
            language: 'en',
            input: { threadId, runId, messages: [{ id: randomUUID(), role: 'user', content: said }] }
        });
    };
    const drain = async (events: AsyncIterable<RunEvent>) => {
        for await (const _ of events);
    };
    const history = (id: string) => chat.conversations.history(marie, id);
    const shown = async (id: string) =>
        (await history(id)).map(m => (m.reasoning ? `reasoning${m.reasoning.ended ? '' : ' (thinking)'}: ${m.reasoning.text}` : `${m.role}: ${m.text}`));

    it('keeps the reasoning where it happened, with what the agent thought', async () => {
        agent.play([...thought('t1', 'Marie has 12 days left; ', 'three weeks is 15 days.'), ...text('m1', 'No.')]);
        const id = randomUUID();
        await drain(await start(id, 'Three weeks in August?', 'run-1'));
        assert.deepEqual(await shown(id), ['user: Three weeks in August?', 'reasoning: Marie has 12 days left; three weeks is 15 days.', 'assistant: No.']);
        // Derived the same way by the web app, which finds it again when it follows the reply anew.
        assert.equal((await history(id))[1]?.id, 'leave:t1~run-1~reasoning');
    });
    it('follows a reasoning streamed in chunks that leave out their message after the first', async () => {
        agent.play([
            { type: 'REASONING_MESSAGE_CHUNK', messageId: 't1', delta: 'Marie has ' },
            { type: 'REASONING_MESSAGE_CHUNK', delta: '12 days left.' },
            ...text('m1', 'No.')
        ]);
        const id = randomUUID();
        await drain(await start(id, 'Three weeks in August?'));
        assert.deepEqual(await shown(id), ['user: Three weeks in August?', 'reasoning: Marie has 12 days left.', 'assistant: No.']);
    });
    it('keeps what the agent wrote after its reasoning after it, even within one message', async () => {
        agent.play([
            { type: 'TEXT_MESSAGE_START', messageId: 'm1', role: 'assistant' },
            { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: 'Let me think. ' },
            ...thought('t1', 'Three weeks is 15 days.'),
            { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: 'No.' },
            { type: 'TEXT_MESSAGE_END', messageId: 'm1' }
        ]);
        const id = randomUUID();
        await drain(await start(id, 'Three weeks in August?', 'run-1'));
        assert.deepEqual(await shown(id), [
            'user: Three weeks in August?',
            'assistant: Let me think. ',
            'reasoning: Three weeks is 15 days.',
            'assistant: No.'
        ]);
        assert.equal((await history(id)).at(-1)?.id, 'leave:m1~t1~run-1~reasoning');
    });
    it('keeps the reasoning of every run when the agent numbers it afresh on each', async () => {
        agent.play([...thought('t1', 'Marie has 12 days left.'), ...text('m1', 'No.')]);
        const id = randomUUID();
        await drain(await start(id, 'Three weeks in August?'));
        agent.play([...thought('t1', 'Two weeks is 10 days.'), ...text('m2', 'Yes.')]);
        await drain(await start(id, 'And two weeks?'));
        assert.deepEqual(await shown(id), [
            'user: Three weeks in August?',
            'reasoning: Marie has 12 days left.',
            'assistant: No.',
            'user: And two weeks?',
            'reasoning: Two weeks is 10 days.',
            'assistant: Yes.'
        ]);
    });
    it('ends a reasoning streamed in chunks once the agent writes its reply', async () => {
        agent.play([{ type: 'REASONING_MESSAGE_CHUNK', messageId: 't1', delta: 'Marie has 12 days left.' }, ...text('m1', 'No.')], 'hold');
        const id = randomUUID();
        const events = await start(id, 'Three weeks in August?');
        for (let next = await events.next(); !next.done && next.value.type !== 'TEXT_MESSAGE_END'; next = await events.next());
        await new Promise(resolve => setImmediate(resolve));
        assert.deepEqual(await shown(id), ['user: Three weeks in August?', 'reasoning: Marie has 12 days left.', 'assistant: No.']);
        await chat.runs.stop(marie, { conversationId: id, agent: 'leave' });
        await drain(events);
    });
    it('ends a reasoning once the agent acts', async () => {
        agent.play(
            [
                { type: 'REASONING_MESSAGE_CHUNK', messageId: 't1', delta: 'Let me look at her balance.' },
                { type: 'TOOL_CALL_START', toolCallId: 'c1', toolCallName: 'balance' }
            ],
            'hold'
        );
        const id = randomUUID();
        const events = await start(id, 'Three weeks in August?');
        for (let next = await events.next(); !next.done && next.value.type !== 'TOOL_CALL_START'; next = await events.next());
        await new Promise(resolve => setImmediate(resolve));
        assert.equal((await shown(id))[1], 'reasoning: Let me look at her balance.');
        await chat.runs.stop(marie, { conversationId: id, agent: 'leave' });
        await drain(events);
    });
    it('goes on with a reasoning the agent takes up again after writing', async () => {
        agent.play([
            ...thinking('t1', 'Marie has 12 days left; '),
            ...text('m1', 'Let me check. '),
            { type: 'REASONING_MESSAGE_CONTENT', messageId: 't1', delta: 'three weeks is 15 days.' },
            { type: 'REASONING_MESSAGE_END', messageId: 't1' },
            ...text('m2', 'No.')
        ]);
        const id = randomUUID();
        await drain(await start(id, 'Three weeks in August?'));
        assert.deepEqual(await shown(id), [
            'user: Three weeks in August?',
            'reasoning: Marie has 12 days left; three weeks is 15 days.',
            'assistant: Let me check. ',
            'assistant: No.'
        ]);
    });
    it('keeps no reasoning the person cannot read', async () => {
        agent.play([
            { type: 'REASONING_MESSAGE_START', messageId: 't1', role: 'reasoning' },
            { type: 'REASONING_ENCRYPTED_VALUE', subtype: 'message', entityId: 't1', encryptedValue: 'opaque' },
            { type: 'REASONING_MESSAGE_END', messageId: 't1' },
            ...text('m1', 'No.')
        ]);
        const id = randomUUID();
        await drain(await start(id, 'Three weeks in August?'));
        assert.deepEqual(await shown(id), ['user: Three weeks in August?', 'assistant: No.']);
    });
    it('never sends the reasoning back to the agent', async () => {
        agent.play([...thought('t1', 'Three weeks is 15 days.'), ...text('m1', 'No.')]);
        const id = randomUUID();
        await drain(await start(id, 'Three weeks in August?'));
        agent.play(text('m2', 'You are welcome.'));
        await drain(await start(id, 'Thanks'));
        assert.deepEqual(
            agent.received[1]?.messages.map(m => m.content),
            ['Three weeks in August?', 'No.', 'Thanks']
        );
    });
    it('keeps the reasoning under way as the agent thinking while the reply runs', async () => {
        agent.play(thinking('t1', 'Marie has 12 days left.'), 'hold');
        const id = randomUUID();
        const events = await start(id, 'Three weeks in August?');
        for (let next = await events.next(); !next.done && next.value.type !== 'REASONING_MESSAGE_CONTENT'; next = await events.next());
        // The chat relays the event before it saves it.
        await new Promise(resolve => setImmediate(resolve));
        assert.deepEqual(await shown(id), ['user: Three weeks in August?', 'reasoning (thinking): Marie has 12 days left.']);
        await chat.runs.stop(marie, { conversationId: id, agent: 'leave' });
        await drain(events);
    });
    it('ends the reasoning under way however the reply ends', async () => {
        for (const ending of ['finish', 'fail', 'hold'] as const) {
            agent.play(thinking('t1', 'Marie has 12 days left.'), ending);
            const id = randomUUID();
            const events = await start(id, 'Three weeks in August?');
            if (ending === 'hold') {
                for (let next = await events.next(); !next.done && next.value.type !== 'REASONING_MESSAGE_CONTENT'; next = await events.next());
                await chat.runs.stop(marie, { conversationId: id, agent: 'leave' });
            }
            await drain(events);
            assert.deepEqual((await shown(id)).slice(1), ['reasoning: Marie has 12 days left.'], ending);
        }
    });
});
