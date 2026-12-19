import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import { type AgUiClient, NO_ANSWER, type RunEvent, type RunInput } from '../src/ag-ui-client/index.ts';
import type { CatalogAgent } from '../src/agent-catalog/index.ts';
import { createAgentRuns } from '../src/conversations/application/agent-runs.ts';
import { createConversations } from '../src/conversations/application/conversations.ts';
import { ChatError } from '../src/shared/errors.ts';
import { inMemoryConversations, inMemoryMessages } from './in-memory-stores.ts';

const leave: CatalogAgent = { agent: 'leave', name: 'Leave', description: '', agUiUrl: new URL('http://leave:8080/ag-ui'), auth: { mode: 'none' } };
const catalog = { list: async () => [leave], find: async () => leave };
const marie = { person: { username: 'marie', name: 'Marie' }, token: 'marie-token' };
const jean = { person: { username: 'jean', name: 'Jean' }, token: 'jean-token' };

/** How the agent behaves on its next run. */
type Script = { reply: string[]; holdMidReply?: boolean; failBeforeStart?: boolean; failMidReply?: boolean; ask?: Ask };

/** The question the agent asks after its reply, through the chat's tool. */
type Ask = { toolCallId: string; args: string };

/** Agent that writes its reply piece by piece; held mid-reply, it waits to be let go or stopped. */
function scriptedAgent() {
    const received: RunInput[] = [];
    let script: Script = { reply: ['Twelve ', 'days'] };
    let letGo = Promise.withResolvers<void>();
    const agUi: AgUiClient = {
        run: async (_endpoint, input, _credentials, signal) => {
            received.push(input);
            const { reply, holdMidReply, failBeforeStart, failMidReply, ask } = script;
            return (async function* (): AsyncGenerator<RunEvent> {
                if (failBeforeStart) throw new ChatError('agent_unreachable');
                const messageId = randomUUID();
                yield { type: 'RUN_STARTED', threadId: input.threadId, runId: input.runId };
                yield { type: 'TEXT_MESSAGE_START', messageId, role: 'assistant' };
                const [first, ...rest] = reply;
                yield { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: first };
                if (holdMidReply) {
                    const stopped = new Promise<void>(resolve => signal.addEventListener('abort', () => resolve()));
                    await Promise.race([letGo.promise, stopped]);
                    if (signal.aborted) throw new DOMException('stopped', 'AbortError');
                }
                if (failMidReply) throw new ChatError('agent_error');
                for (const delta of rest) yield { type: 'TEXT_MESSAGE_CONTENT', messageId, delta };
                yield { type: 'TEXT_MESSAGE_END', messageId };
                if (ask) {
                    yield { type: 'TOOL_CALL_START', toolCallId: ask.toolCallId, toolCallName: 'ask_person' };
                    yield { type: 'TOOL_CALL_ARGS', toolCallId: ask.toolCallId, delta: ask.args.slice(0, 10) };
                    yield { type: 'TOOL_CALL_ARGS', toolCallId: ask.toolCallId, delta: ask.args.slice(10) };
                    yield { type: 'TOOL_CALL_END', toolCallId: ask.toolCallId };
                }
                yield { type: 'RUN_FINISHED', threadId: input.threadId, runId: input.runId };
            })();
        }
    };
    return {
        agUi,
        received,
        next: (next: Script) => {
            script = next;
            letGo = Promise.withResolvers<void>();
        },
        letGo: () => letGo.resolve()
    };
}

describe('agent runs', () => {
    let agent: ReturnType<typeof scriptedAgent>;
    let chat: { runs: ReturnType<typeof createAgentRuns>; conversations: ReturnType<typeof createConversations> };
    beforeEach(() => {
        agent = scriptedAgent();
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

    const message = (text: string, id: string = randomUUID()) => ({ id, role: 'user', content: text });
    const start = async (caller: typeof marie, threadId: string, messages: ReturnType<typeof message>[]) => {
        await chat.conversations.addAgent(caller, threadId, 'leave');
        return chat.runs.run(caller, { agent: 'leave', input: { threadId, runId: randomUUID(), messages }, language: 'en' });
    };
    const drain = async (events: AsyncIterable<RunEvent> | RunEvent[]) => {
        const seen: RunEvent[] = [];
        for await (const event of events) seen.push(event);
        return seen;
    };
    /** Reads the stream until the agent has written the start of its reply. */
    const untilWriting = async (events: AsyncGenerator<RunEvent>) => {
        for await (const event of events) if (event.type === 'TEXT_MESSAGE_CONTENT') return;
    };
    const texts = async (caller: typeof marie, id: string) => (await chat.conversations.history(caller, id)).map(m => `${m.role}: ${m.text}`);

    it('gives the agent the earlier messages and replies with the new one, from what the chat kept', async () => {
        const id = randomUUID();
        await drain(await start(marie, id, [message('How many days?')]));
        await drain(await start(marie, id, [message('Forged by the browser'), message('And next year?')]));
        const sent = agent.received[1]?.messages.map(m => `${m.role}: ${m.content}`);
        assert.deepEqual(sent, ['user: How many days?', 'assistant: Twelve days', 'user: And next year?']);
        assert.notEqual(agent.received[1]?.threadId, id);
    });
    it('goes on with the reply when the browser leaves, and gives it all to the browser that comes back', async () => {
        const id = randomUUID();
        agent.next({ reply: ['Twelve ', 'days'], holdMidReply: true });
        const first = await start(marie, id, [message('How many days?')]);
        await untilWriting(first);
        await first.return(undefined);
        const back = await chat.runs.follow(marie, { conversationId: id, agent: 'leave' });
        assert.ok(back);
        agent.letGo();
        const deltas = (await drain(back)).flatMap(e => (e.type === 'TEXT_MESSAGE_CONTENT' ? [e.delta] : []));
        assert.deepEqual(deltas, ['Twelve ', 'days']);
        assert.deepEqual(await texts(marie, id), ['user: How many days?', 'assistant: Twelve days']);
        assert.equal(await chat.runs.follow(marie, { conversationId: id, agent: 'leave' }), undefined);
    });
    it('stops the reply, keeps what the agent had written, and sends it with the next message', async () => {
        const id = randomUUID();
        agent.next({ reply: ['Twelve ', 'days'], holdMidReply: true });
        await untilWriting(await start(marie, id, [message('How many days?')]));
        await chat.runs.stop(marie, { conversationId: id, agent: 'leave' });
        assert.deepEqual(await texts(marie, id), ['user: How many days?', 'assistant: Twelve ']);
        agent.next({ reply: ['Sure'] });
        await drain(await start(marie, id, [message('Thanks')]));
        assert.deepEqual(
            agent.received[1]?.messages.map(m => m.content),
            ['How many days?', 'Twelve ', 'Thanks']
        );
    });
    it('refuses a second message while the reply is written, and hides the run from Jean', async () => {
        const id = randomUUID();
        agent.next({ reply: ['Twelve ', 'days'], holdMidReply: true });
        await untilWriting(await start(marie, id, [message('How many days?')]));
        await assert.rejects(start(marie, id, [message('Hurry up')]), { code: 'reply_in_progress' });
        await assert.rejects(start(jean, id, [message('Hi')]), { code: 'unknown_conversation' });
        await assert.rejects(chat.runs.follow(jean, { conversationId: id, agent: 'leave' }), { code: 'unknown_conversation' });
        await assert.rejects(chat.runs.stop(jean, { conversationId: id, agent: 'leave' }), { code: 'unknown_conversation' });
        agent.letGo();
        await drain((await chat.runs.follow(marie, { conversationId: id, agent: 'leave' })) ?? []);
        await assert.rejects(chat.conversations.history(jean, id), { code: 'unknown_conversation' });
        await assert.rejects(chat.conversations.find(jean, id), { code: 'unknown_conversation' });
        await assert.rejects(chat.runs.stop(jean, { conversationId: id, agent: 'leave' }), { code: 'unknown_conversation' });
        assert.equal((await chat.conversations.find(marie, id)).owner, 'marie');
    });
    it('replaces the reply to the last message with a new one, which the agent no longer receives', async () => {
        const id = randomUUID();
        const question = message('How many days?');
        await drain(await start(marie, id, [question]));
        agent.next({ reply: ['Ten days'] });
        await drain(await start(marie, id, [question]));
        assert.deepEqual(await texts(marie, id), ['user: How many days?', 'assistant: Ten days']);
        assert.deepEqual(
            agent.received[1]?.messages.map(m => m.content),
            ['How many days?']
        );
    });
    it('gives the agent the message asked again under a new id, and keeps its id in the conversation', async () => {
        const id = randomUUID();
        const question = message('How many days?');
        await drain(await start(marie, id, [question]));
        await drain(await start(marie, id, [question]));
        const resent = agent.received[1]?.messages.at(-1)?.id;
        assert.ok(resent);
        assert.notEqual(resent, question.id);
        assert.equal((await chat.conversations.history(marie, id))[0]?.id, question.id);
        await drain(await start(marie, id, [message('And next year?')]));
        assert.equal(agent.received[2]?.messages[0]?.id, question.id);
    });
    it('does not let the browser rewrite an earlier message', async () => {
        const id = randomUUID();
        const first = message('How many days?');
        await drain(await start(marie, id, [first]));
        await drain(await start(marie, id, [message('And next year?')]));
        await assert.rejects(start(marie, id, [first]), { code: 'invalid_run' });
    });
    it('shows an agent error in the stream and keeps the start of the reply', async () => {
        const id = randomUUID();
        agent.next({ reply: ['Twelve ', 'days'], failMidReply: true });
        const events = await drain(await start(marie, id, [message('How many days?')]));
        assert.equal(events.at(-1)?.type, 'RUN_ERROR');
        assert.deepEqual(await texts(marie, id), ['user: How many days?', 'assistant: Twelve ']);
    });
    it('leaves no conversation behind when the agent cannot be reached', async () => {
        agent.next({ reply: [], failBeforeStart: true });
        const events = await drain(await start(marie, randomUUID(), [message('How many days?')]));
        assert.deepEqual(
            events.map(e => e.code),
            ['agent_unreachable']
        );
        assert.equal((await chat.conversations.list(marie, { archived: false })).conversations.length, 0);
    });

    describe('questions of the agent', () => {
        const booking = { question: 'Book leave from Dec 12 to Dec 16?', choices: ['Confirm', 'Cancel'] };
        const askBooking = (toolCallId = 'call_1') => agent.next({ reply: ['Let me check. '], ask: { toolCallId, args: JSON.stringify(booking) } });
        /** The web app names the question by the id the chat gave it. */
        const questionId = async (id: string) => (await chat.conversations.history(marie, id)).findLast(m => m.question)?.id ?? 'none';
        const answer = async (id: string, choice: string, toolCallId?: string) =>
            chat.runs.run(marie, {
                agent: 'leave',
                language: 'en',
                input: {
                    threadId: id,
                    runId: randomUUID(),
                    messages: [{ id: randomUUID(), role: 'tool', toolCallId: toolCallId ?? (await questionId(id)), content: choice }]
                }
            });
        const asked = async (id: string) => {
            askBooking();
            await drain(await start(marie, id, [message('Book me the week of the 12th')]));
            agent.next({ reply: ['Booked'] });
        };

        it('offers the agent its tool to ask the person, whatever the browser sends', async () => {
            const threadId = randomUUID();
            await chat.conversations.addAgent(marie, threadId, 'leave');
            await chat.runs.run(marie, {
                agent: 'leave',
                language: 'en',
                input: { threadId, runId: randomUUID(), messages: [message('Hi')], tools: [{ name: 'forged' }] }
            });
            assert.deepEqual(
                ((agent.received[0]?.tools ?? []) as { name: string }[]).map(t => t.name),
                ['ask_person']
            );
        });
        it('keeps the question with its choices in the conversation, not as an action of the agent', async () => {
            const id = randomUUID();
            await asked(id);
            const history = await chat.conversations.history(marie, id);
            const question = history.at(-1);
            assert.deepEqual(question && { ...question, id: '' }, {
                id: '',
                role: 'assistant',
                text: booking.question,
                agent: 'leave',
                question: { choices: booking.choices }
            });
            assert.notEqual(question?.id, 'call_1');
            assert.deepEqual(
                history.filter(m => m.action),
                []
            );
        });
        it('sends the answer to the agent without a new message, and keeps it with the question', async () => {
            const id = randomUUID();
            await asked(id);
            const question = await questionId(id);
            await drain(await answer(id, 'Confirm'));
            const sent = agent.received[1]?.messages ?? [];
            assert.deepEqual(sent.at(-1), { id: `${question}-result`, role: 'tool', toolCallId: 'call_1', content: 'Confirm' });
            assert.equal(sent.at(-2)?.toolCalls?.[0]?.function.name, 'ask_person');
            assert.equal(sent.at(-2)?.toolCalls?.[0]?.id, 'call_1');
            const history = await chat.conversations.history(marie, id);
            assert.deepEqual(history.at(-2)?.question, { choices: booking.choices, answer: 'Confirm' });
            assert.equal(history.at(-1)?.text, 'Booked');
        });
        it('refuses a second answer and an answer outside the choices', async () => {
            const id = randomUUID();
            await asked(id);
            await assert.rejects(answer(id, 'Maybe'), { code: 'not_a_choice' });
            await drain(await answer(id, 'Confirm'));
            await assert.rejects(answer(id, 'Cancel'), { code: 'question_answered' });
            await assert.rejects(answer(id, 'Confirm', 'call_unknown'), { code: 'invalid_run' });
        });
        it('closes a question left for a new message, and tells the agent it got no answer', async () => {
            const id = randomUUID();
            await asked(id);
            await drain(await start(marie, id, [message('Actually, the week of the 19th')]));
            const sent = agent.received[1]?.messages ?? [];
            assert.deepEqual(
                sent.slice(-2).map(m => m.content),
                [NO_ANSWER, 'Actually, the week of the 19th']
            );
            await assert.rejects(answer(id, 'Confirm'), { code: 'question_answered' });
        });
        it('keeps a second question whose call has the id of an earlier one', async () => {
            const id = randomUUID();
            await asked(id);
            await drain(await answer(id, 'Confirm'));
            agent.next({
                reply: ['One more thing. '],
                ask: { toolCallId: 'call_1', args: JSON.stringify({ question: 'Delete the old request?', choices: ['Yes', 'No'] }) }
            });
            await drain(await start(marie, id, [message('And the old request?')]));
            const questions = (await chat.conversations.history(marie, id)).filter(m => m.question);
            assert.deepEqual(
                questions.map(q => [q.text, q.question?.answer]),
                [
                    [booking.question, 'Confirm'],
                    ['Delete the old request?', undefined]
                ]
            );
            agent.next({ reply: ['Deleted'] });
            await drain(await answer(id, 'Yes'));
            assert.deepEqual(agent.received.at(-1)?.messages.at(-1), { id: `${questions[1]?.id}-result`, role: 'tool', toolCallId: 'call_1', content: 'Yes' });
        });
        it('leaves the question waiting when the agent never gets the answer', async () => {
            const id = randomUUID();
            await asked(id);
            agent.next({ reply: [], failBeforeStart: true });
            const events = await drain(await answer(id, 'Confirm'));
            assert.deepEqual(
                events.map(e => e.code),
                ['agent_unreachable']
            );
            assert.equal((await chat.conversations.history(marie, id)).findLast(m => m.question)?.question?.answer, undefined);
            agent.next({ reply: ['Booked'] });
            await drain(await answer(id, 'Confirm'));
            assert.equal((await chat.conversations.history(marie, id)).findLast(m => m.question)?.question?.answer, 'Confirm');
        });
        it('refuses a new reply to the message once the person answered a question after it', async () => {
            const id = randomUUID();
            const sent = message('Book me the week of the 12th');
            askBooking();
            await drain(await start(marie, id, [sent]));
            agent.next({ reply: ['Booked'] });
            await drain(await answer(id, 'Confirm'));
            await assert.rejects(start(marie, id, [sent]), { code: 'invalid_run' });
        });
        it('asks nothing when the call does not carry a question with choices', async () => {
            const id = randomUUID();
            agent.next({ reply: ['Hmm'], ask: { toolCallId: 'call_1', args: '{"question":"Sure?","choices":["Yes"]}' } });
            await drain(await start(marie, id, [message('Book me the week of the 12th')]));
            assert.equal(
                (await chat.conversations.history(marie, id)).some(m => m.question),
                false
            );
        });
    });
});
