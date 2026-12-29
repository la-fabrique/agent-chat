import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import type { AgUiClient, RunEvent, RunInput } from '../src/ag-ui-client/index.ts';
import type { CatalogAgent } from '../src/agent-catalog/index.ts';
import { createAgentRuns } from '../src/conversations/application/agent-runs.ts';
import { createConversations } from '../src/conversations/application/conversations.ts';
import { quoteBlock } from '../src/conversations/domain/agent-view.ts';
import { newMessage } from '../src/conversations/domain/message.ts';
import { ChatError } from '../src/shared/errors.ts';
import { inMemoryConversations, inMemoryMessages } from './in-memory-stores.ts';

const agentAt = (agent: string, name: string, openingMessage?: string): CatalogAgent => ({
    agent,
    name,
    description: '',
    agUiUrl: new URL(`http://${agent}:8080/ag-ui`),
    auth: { mode: 'none' },
    ...(openingMessage ? { openingMessage } : {})
});
const marie = { person: { username: 'marie', name: 'Marie' }, token: 'marie-token' };
const jean = { person: { username: 'jean', name: 'Jean' }, token: 'jean-token' };

/**
 * How an agent behaves on its next runs: held mid-reply, it waits to be let go or stopped; `ask`: the question it asks
 * the person after its reply, through the chat's tool.
 */
type Script = { reply: string; hold?: boolean; fail?: boolean; ask?: { question: string; choices: string[] } };

/** Agents reached each at its own address, every one numbering its messages from "1", as some agents do. */
function scriptedAgents() {
    const received = new Map<string, RunInput[]>();
    const scripts = new Map<string, Script>();
    let letGo = Promise.withResolvers<void>();
    const agUi: AgUiClient = {
        run: async (endpoint, input, _credentials, signal) => {
            const agent = endpoint.hostname;
            received.set(agent, [...(received.get(agent) ?? []), input]);
            const { reply, hold, fail, ask } = scripts.get(agent) ?? { reply: `${agent} replies` };
            return (async function* (): AsyncGenerator<RunEvent> {
                yield { type: 'RUN_STARTED', threadId: input.threadId, runId: input.runId };
                yield { type: 'TEXT_MESSAGE_START', messageId: '1', role: 'assistant' };
                yield { type: 'TEXT_MESSAGE_CONTENT', messageId: '1', delta: reply.slice(0, 3) };
                if (hold) {
                    const stopped = new Promise<void>(resolve => signal.addEventListener('abort', () => resolve()));
                    await Promise.race([letGo.promise, stopped]);
                    if (signal.aborted) throw new DOMException('stopped', 'AbortError');
                }
                if (fail) throw new ChatError('agent_error');
                yield { type: 'TEXT_MESSAGE_CONTENT', messageId: '1', delta: reply.slice(3) };
                yield { type: 'TEXT_MESSAGE_END', messageId: '1' };
                if (ask) {
                    yield { type: 'TOOL_CALL_START', toolCallId: 'call_1', toolCallName: 'ask_person' };
                    yield { type: 'TOOL_CALL_ARGS', toolCallId: 'call_1', delta: JSON.stringify(ask) };
                    yield { type: 'TOOL_CALL_END', toolCallId: 'call_1' };
                }
                yield { type: 'RUN_FINISHED', threadId: input.threadId, runId: input.runId };
            })();
        }
    };
    return {
        agUi,
        runsOf: (agent: string) => received.get(agent) ?? [],
        behave: (agent: string, script: Script) => void scripts.set(agent, script),
        letGo: () => {
            letGo.resolve();
            letGo = Promise.withResolvers<void>();
        }
    };
}

describe('several agents in a conversation', () => {
    let agents: ReturnType<typeof scriptedAgents>;
    let offered: CatalogAgent[];
    let messages: ReturnType<typeof inMemoryMessages>;
    let chat: { runs: ReturnType<typeof createAgentRuns>; conversations: ReturnType<typeof createConversations> };
    beforeEach(() => {
        agents = scriptedAgents();
        offered = [agentAt('leave', 'Leave'), agentAt('payroll', 'Payroll')];
        messages = inMemoryMessages();
        let tick = 0;
        const find = async (_token: string, agent: string) => {
            const found = offered.find(a => a.agent === agent);
            if (!found) throw new ChatError('agent_not_offered');
            return found;
        };
        const deps = {
            catalog: { list: async () => offered, find },
            store: inMemoryConversations(),
            messages,
            tokens: { agentToken: async () => undefined, personTokenFor: async () => undefined },
            clock: { now: () => new Date(Date.UTC(2026, 11, 19) + ++tick * 1000) },
            ids: { next: randomUUID }
        };
        chat = { runs: createAgentRuns({ ...deps, agUi: agents.agUi }), conversations: createConversations(deps) };
    });

    const message = (text: string, id: string = randomUUID()) => ({ id, role: 'user', content: text });
    const input = (threadId: string, messages: ReturnType<typeof message>[]) => ({ threadId, runId: randomUUID(), messages });
    const start = (agent: string, threadId: string, sent?: ReturnType<typeof message>) =>
        chat.runs.run(marie, { agent, input: input(threadId, sent ? [sent] : []), language: 'en' });
    const drain = async (events: AsyncIterable<RunEvent>) => {
        const seen: RunEvent[] = [];
        for await (const event of events) seen.push(event);
        return seen;
    };
    const untilWriting = async (events: AsyncGenerator<RunEvent>) => {
        for (let next = await events.next(); !next.done && next.value.type !== 'TEXT_MESSAGE_CONTENT'; next = await events.next());
    };
    /** Marie writes to the agents she names, one run each, as the web app does; waits for every reply. */
    const write = async (threadId: string, text: string, ...named: string[]) => {
        const sent = message(text);
        const streams = [];
        for (const agent of named) streams.push(await start(agent, threadId, sent));
        await Promise.all(streams.map(drain));
        return sent;
    };
    /** A message to no agent, as the chat kept them before it refused them. */
    const keepUnnamed = (threadId: string, text: string) => messages.startTurn(threadId, newMessage({ id: randomUUID(), text, files: [] }, []), []);
    const conversationWith = async (...held: string[]) => {
        const id = randomUUID();
        for (const agent of held) await chat.conversations.addAgent(marie, id, agent);
        return id;
    };
    const shown = async (id: string) => (await chat.conversations.history(marie, id)).map(m => `${m.agent ?? 'marie'}: ${m.text}`);
    const lastReceived = (agent: string) => agents.runsOf(agent).at(-1)?.messages ?? [];
    const answer = async (agent: string, threadId: string, choice: string) => {
        const question = (await chat.conversations.history(marie, threadId)).findLast(m => m.agent === agent && m.question);
        const answered = { id: randomUUID(), role: 'tool', toolCallId: question?.id ?? 'none', content: choice };
        return chat.runs.run(marie, { agent, input: { threadId, runId: randomUUID(), messages: [answered] }, language: 'en' });
    };

    it('adds only an agent offered to the person, once, and tells which agents the conversation holds', async () => {
        const id = await conversationWith('leave', 'payroll');
        const again = await chat.conversations.addAgent(marie, id, 'leave');
        assert.deepEqual(
            again.agents.map(a => a.name),
            ['Leave', 'Payroll']
        );
        await assert.rejects(chat.conversations.addAgent(marie, id, 'expenses'), { code: 'agent_not_offered' });
        await assert.rejects(chat.conversations.addAgent(jean, id, 'leave'), { code: 'unknown_conversation' });
    });
    it('refuses a message to an agent the conversation does not hold, without reaching it', async () => {
        const id = await conversationWith('leave');
        await assert.rejects(start('payroll', id, message('Hi')), { code: 'agent_not_in_conversation' });
        assert.equal(agents.runsOf('payroll').length, 0);
    });
    it('keeps a message named to two agents once, and their replies in the order the person named them', async () => {
        const id = await conversationWith('leave', 'payroll');
        agents.behave('leave', { reply: 'Twelve days', hold: true });
        const sent = message('How much does a week cost?');
        const leave = await start('leave', id, sent);
        await untilWriting(leave);
        await drain(await start('payroll', id, sent));
        agents.letGo();
        await drain(leave);
        assert.deepEqual(await shown(id), ['marie: How much does a week cost?', 'leave: Twelve days', 'payroll: payroll replies']);
        assert.deepEqual((await chat.conversations.history(marie, id))[0]?.to, ['leave', 'payroll']);
    });
    it('keeps the replies of two agents apart even when they give them the same identifier', async () => {
        const id = await conversationWith('leave', 'payroll');
        await write(id, 'Hello', 'leave', 'payroll');
        const ids = (await chat.conversations.history(marie, id)).slice(1).map(m => m.id);
        assert.deepEqual(ids, ['leave:1', 'payroll:1']);
    });
    it('refuses a message that names no agent, keeps nothing of it, and leaves the conversation of another person unknown', async () => {
        const id = await conversationWith('leave', 'payroll');
        await assert.rejects(chat.runs.refuseUnnamed(marie, id), { code: 'no_agent_named', status: 400 });
        await assert.rejects(chat.runs.refuseUnnamed(jean, id), { code: 'unknown_conversation' });
        assert.deepEqual(await shown(id), []);
        assert.equal(agents.runsOf('leave').length + agents.runsOf('payroll').length, 0);
    });
    it('lets the person write to an agent while another one replies, and refuses the busy one', async () => {
        const id = await conversationWith('leave', 'payroll');
        agents.behave('payroll', { reply: 'Let me check', hold: true });
        const payroll = await start('payroll', id, message('A week unpaid?'));
        await untilWriting(payroll);
        await assert.rejects(start('payroll', id, message('And two weeks?')), { code: 'reply_in_progress' });
        await write(id, 'How many days left?', 'leave');
        agents.letGo();
        await drain(payroll);
        assert.deepEqual(await shown(id), ['marie: A week unpaid?', 'payroll: Let me check', 'marie: How many days left?', 'leave: leave replies']);
    });
    it('stops the reply of one agent and leaves the other going', async () => {
        const id = await conversationWith('leave', 'payroll');
        agents.behave('leave', { reply: 'Twelve days', hold: true });
        agents.behave('payroll', { reply: 'Let me check', hold: true });
        const sent = message('A week unpaid?');
        const [leave, payroll] = [await start('leave', id, sent), await start('payroll', id, sent)];
        await Promise.all([untilWriting(leave), untilWriting(payroll)]);
        await chat.runs.stop(marie, { conversationId: id, agent: 'payroll' });
        assert.ok(await chat.runs.follow(marie, { conversationId: id, agent: 'leave' }));
        assert.equal(await chat.runs.follow(marie, { conversationId: id, agent: 'payroll' }), undefined);
        agents.letGo();
        await drain(leave);
        assert.deepEqual(await shown(id), ['marie: A week unpaid?', 'leave: Twelve days', 'payroll: Let']);
    });
    it('keeps the reply of the other agent when one fails', async () => {
        const id = await conversationWith('leave', 'payroll');
        agents.behave('payroll', { reply: 'Let me check', fail: true });
        await write(id, 'A week unpaid?', 'leave', 'payroll');
        assert.deepEqual(await shown(id), ['marie: A week unpaid?', 'leave: leave replies', 'payroll: Let']);
    });
    it('quotes to an agent the turns it did not take part in, an old message to no agent included, each with its author, and names every author', async () => {
        const id = await conversationWith('leave', 'payroll');
        agents.behave('leave', { reply: 'You have 12 days left' });
        await write(id, 'How many days?', 'leave');
        await keepUnnamed(id, 'Thanks');
        await write(id, 'And over two weeks?', 'payroll');
        const quoted = quoteBlock([
            { author: 'Marie', text: 'How many days?' },
            { author: 'Leave', text: 'You have 12 days left' },
            { author: 'Marie', text: 'Thanks' }
        ]);
        assert.deepEqual(
            lastReceived('payroll').map(m => [m.role, m.name, m.content]),
            [['user', 'Marie', `${quoted}\n\nAnd over two weeks?`]]
        );
        await write(id, 'And next year?', 'leave');
        const again = quoteBlock([
            { author: 'Marie', text: 'Thanks' },
            { author: 'Marie', text: 'And over two weeks?' },
            { author: 'Payroll', text: 'payroll replies' }
        ]);
        assert.deepEqual(
            lastReceived('leave').map(m => [m.id === '1' || m.role === 'user', m.role, m.name, m.content]),
            [
                [true, 'user', 'Marie', 'How many days?'],
                [true, 'assistant', 'Leave', 'You have 12 days left'],
                [true, 'user', 'Marie', `${again}\n\nAnd next year?`]
            ]
        );
    });
    it("leaves an agent's question waiting while the person writes to another agent, and closes it with a message to that agent", async () => {
        const id = await conversationWith('leave', 'payroll');
        agents.behave('leave', { reply: 'Let me check', ask: { question: 'Book Monday?', choices: ['Yes', 'No'] } });
        await write(id, 'Book me Monday off', 'leave');
        agents.behave('leave', { reply: 'Booked' });
        await write(id, 'How much does the week cost?', 'payroll');
        await drain(await answer('leave', id, 'Yes'));
        assert.equal((await chat.conversations.history(marie, id)).find(m => m.question)?.question?.answer, 'Yes');
        agents.behave('leave', { reply: 'Let me check', ask: { question: 'Book Tuesday?', choices: ['Yes', 'No'] } });
        await write(id, 'And Tuesday?', 'leave');
        agents.behave('leave', { reply: 'Fine' });
        await write(id, 'Never mind', 'leave');
        await assert.rejects(answer('leave', id, 'Yes'), { code: 'question_answered' });
    });
    it('gives each agent a thread of its own, never the conversation identifier', async () => {
        const id = await conversationWith('leave', 'payroll');
        await write(id, 'Hello', 'leave', 'payroll');
        const threads = [agents.runsOf('leave')[0]?.threadId, agents.runsOf('payroll')[0]?.threadId];
        assert.equal(new Set([id, ...threads]).size, 3);
    });
    it('asks one of the agents named for a new reply and leaves the other reply as it was', async () => {
        const id = await conversationWith('leave', 'payroll');
        const sent = await write(id, 'A week unpaid?', 'leave', 'payroll');
        agents.behave('payroll', { reply: 'Minus 480 euros' });
        await drain(await start('payroll', id, sent));
        assert.deepEqual(await shown(id), ['marie: A week unpaid?', 'leave: leave replies', 'payroll: Minus 480 euros']);
        assert.deepEqual(
            lastReceived('payroll').map(m => m.content),
            ['A week unpaid?']
        );
        assert.notEqual(lastReceived('payroll')[0]?.id, sent.id);
    });
    it('lets each agent chosen greet before the person writes, never after, and never hands its opening message to another', async () => {
        offered = [agentAt('leave', 'Leave', 'Greet the user.'), agentAt('payroll', 'Payroll', 'Welcome the user.')];
        const id = await conversationWith('leave', 'payroll');
        agents.behave('leave', { reply: 'Hello Marie' });
        await drain(await start('leave', id));
        await assert.rejects(start('leave', id), { code: 'invalid_run' });
        await write(id, 'When is payday?', 'payroll');
        await assert.rejects(start('payroll', id), { code: 'invalid_run' });
        const quoted = quoteBlock([{ author: 'Leave', text: 'Hello Marie' }]);
        assert.deepEqual(
            lastReceived('payroll').map(m => m.content),
            [`${quoted}\n\nWhen is payday?`]
        );
        assert.deepEqual(await shown(id), ['leave: Hello Marie', 'marie: When is payday?', 'payroll: payroll replies']);
    });
    it('takes back a greeting that failed and keeps the conversation another agent greeted in', async () => {
        offered = [agentAt('leave', 'Leave', 'Greet the user.'), agentAt('payroll', 'Payroll', 'Welcome the user.')];
        const id = await conversationWith('leave', 'payroll');
        agents.behave('leave', { reply: 'Hello Marie' });
        await drain(await start('leave', id));
        agents.behave('payroll', { reply: 'Welcome', fail: true });
        await drain(await start('payroll', id));
        assert.deepEqual(await shown(id), ['leave: Hello Marie']);
    });
    it('takes back a conversation only a failed greeting was in, and lets the person write once its agent joins again', async () => {
        offered = [agentAt('leave', 'Leave', 'Greet the user.')];
        const id = await conversationWith('leave');
        agents.behave('leave', { reply: 'Hello Marie', fail: true });
        await drain(await start('leave', id));
        await assert.rejects(write(id, 'How many days left?', 'leave'), { code: 'unknown_conversation' });
        agents.behave('leave', { reply: 'Twelve days' });
        await chat.conversations.addAgent(marie, id, 'leave');
        await write(id, 'How many days left?', 'leave');
        assert.deepEqual(await shown(id), ['marie: How many days left?', 'leave: Twelve days']);
    });
});
