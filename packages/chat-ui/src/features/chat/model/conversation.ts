// Conversation shown, built from the AG-UI events of the replies or from the messages the chat keeps. It holds several
// agents, each writing its own reply, several at once: what an agent writes is kept under that agent, and its events
// only touch its own messages. A followed reply starts again from its first event: each event rewrites the agent's
// message it names instead of adding to it twice. What an agent writes after a call or a reasoning, even in a message
// it began before, goes after it, under an id the chat derives the same way: the agent's message and call, or
// reasoning. A reasoning, under an id derived from the agent's and the run, shows only once it has text Marie can
// read, and ends once the agent writes or acts.
import type { ConversationAgent, ConversationEvent, RunEvent, StoredAction, StoredFile, StoredMessage, StoredReasoning } from '../../../shared/api/types.ts';

export type ChatMessage = StoredMessage;

/**
 * `threadId` is chosen by the web app before the first message; `id` is known once the chat saved a message in the
 * conversation, when an agent started its first reply. `agents`: the agents it holds, in the order they joined.
 * `failures`: what each agent said when its last reply failed. `replyFrom`: where each agent's reply to what Marie last
 * sent it starts in `messages`, since an agent may have written after its question before she answered it, and another
 * agent may still be replying to what she sent before; unknown in a reopened conversation. `writings`: the run followed
 * for each agent.
 */
export type Conversation = {
    threadId: string;
    id?: string;
    title?: string;
    agents: ConversationAgent[];
    messages: ChatMessage[];
    failures: Record<string, string>;
    replyFrom: Record<string, number>;
    writings: Record<string, Writing>;
    /** In Marie's list: once she wrote in it. */
    listed?: boolean;
};

/**
 * In the run followed: the run, the message each of the agent's messages goes on in, the agent's last call or
 * reasoning, the reasoning met so far and the last one, which a chunk without its message goes on.
 */
type Writing = { run?: string; open: Record<string, string>; after?: string; thought?: Record<string, true>; reasoning?: string };

export const newConversation = (agents: ConversationAgent[] = []): Conversation => ({
    threadId: crypto.randomUUID(),
    agents,
    messages: [],
    failures: {},
    replyFrom: {},
    writings: {}
});

export const fromHistory = (id: string, summary: { title: string; agents: ConversationAgent[] }, messages: ChatMessage[]): Conversation => ({
    threadId: id,
    id,
    title: summary.title,
    agents: summary.agents,
    messages,
    failures: {},
    replyFrom: {},
    writings: {},
    listed: true
});

/** An agent joins the conversation once. */
export function withAgent(conversation: Conversation, agent: ConversationAgent): Conversation {
    if (conversation.agents.some(a => a.agent === agent.agent)) return conversation;
    return { ...conversation, agents: [...conversation.agents, agent] };
}

/**
 * Marie has written in the conversation, or answered a question an agent asked in its greeting: an agent that speaks
 * first may have greeted her before.
 */
export const hasWritten = (conversation: Conversation): boolean => conversation.messages.some(m => m.role === 'user' || m.question?.answer !== undefined);

/** The conversation as the chat saved it: the replies it kept replace the ones followed so far. */
export const withSaved = (conversation: Conversation, messages: ChatMessage[]): Conversation => ({ ...conversation, messages });

export const CONVERSATION_EVENT = 'conversation';

/** The tool the chat offers the agent to ask Marie a question. */
const ASK_PERSON = 'ask_person';

/** The agent asks Marie a question: the chat keeps it, checked, and the conversation is read again once the run ends. */
export const asksPerson = (event: RunEvent): boolean => event.type === 'TOOL_CALL_START' && 'toolCallName' in event && event.toolCallName === ASK_PERSON;

/**
 * A question waits for Marie until she answers it or writes a new message to the agent that asked it instead: a
 * message to another agent, or to none, leaves it waiting.
 */
export function isWaiting(conversation: Conversation, questionId: string): boolean {
    const index = conversation.messages.findIndex(m => m.id === questionId);
    const asked = conversation.messages[index];
    if (!asked?.question || asked.question.answer !== undefined) return false;
    const agent = asked.agent ?? '';
    return !conversation.messages.slice(index + 1).some(m => m.role === 'user' && (m.to ?? []).includes(agent));
}

export function addAnswer(conversation: Conversation, questionId: string, choice: string): Conversation {
    const asked = conversation.messages.find(m => m.id === questionId && m.question)?.agent;
    const messages = conversation.messages.map(m => (m.id === questionId && m.question ? { ...m, question: { ...m.question, answer: choice } } : m));
    return askedAgain({ ...conversation, messages }, asked === undefined ? [] : [asked], conversation);
}

/**
 * The files of a message Marie just sent are shown at once; the chat gives them their identifiers once it kept them.
 * `to`: the agents she names, in order.
 */
export function addQuestion(conversation: Conversation, question: { id: string; text: string; to: string[]; files?: StoredFile[] }): Conversation {
    const { files, ...sent } = question;
    const messages: ChatMessage[] = [...conversation.messages, { ...sent, role: 'user', ...(files?.length ? { files } : {}) }];
    return askedAgain({ ...conversation, messages }, question.to, conversation);
}

/**
 * The agents asked start a new reply at the end of the messages, without their last failure; the others keep where
 * their reply started, measured in the conversation `before`, since one may still be writing it.
 */
function askedAgain(conversation: Conversation, asked: string[], before: Conversation): Conversation {
    const kept = Object.fromEntries(before.agents.map(({ agent }) => [agent, replyStart(before, agent)]));
    const failures = Object.fromEntries(Object.entries(conversation.failures).filter(([agent]) => !asked.includes(agent)));
    const starts = Object.fromEntries(asked.map(agent => [agent, conversation.messages.length]));
    return { ...conversation, failures, replyFrom: { ...kept, ...starts } };
}

/** The person's message no agent received leaves the conversation. */
export function dropQuestion(conversation: Conversation, questionId: string): Conversation {
    return { ...conversation, messages: conversation.messages.filter(m => m.id !== questionId) };
}

const lastQuestionIndex = (conversation: Conversation): number => conversation.messages.findLastIndex(m => m.role === 'user');

/** A new reply of the agent to the last message replaces what it wrote after it; the other agents' replies stay. */
export function forgetLastReplies(conversation: Conversation, agent: string): Conversation {
    const last = lastQuestionIndex(conversation);
    const { [agent]: _failure, ...failures } = conversation.failures;
    const messages = conversation.messages.filter((m, i) => i <= last || m.agent !== agent);
    return { ...conversation, failures, messages, replyFrom: { ...conversation.replyFrom, [agent]: last + 1 } };
}

/**
 * A new reply of the agent to the last message, when that message names it, unless Marie answered a question the
 * agent asked since: the agent may already have acted on it.
 */
export function canAskAgain(conversation: Conversation, agent: string): boolean {
    const last = lastQuestionIndex(conversation);
    if (!conversation.messages[last]?.to?.includes(agent)) return false;
    return !conversation.messages.slice(last + 1).some(m => m.agent === agent && m.question?.answer !== undefined);
}

export function lastQuestion(conversation: Conversation): ChatMessage | undefined {
    return conversation.messages[lastQuestionIndex(conversation)];
}

/** RUN_FINISHED or RUN_ERROR: the run ended on the agent's side, nothing more is to be followed. */
export const endsRun = (event: RunEvent): boolean => event.type === 'RUN_FINISHED' || event.type === 'RUN_ERROR';

export function conversationEventOf(event: RunEvent): ConversationEvent | undefined {
    if (event.type !== 'CUSTOM' || !('name' in event) || event.name !== CONVERSATION_EVENT) return undefined;
    return event.value as ConversationEvent;
}

/** Same as the chat's: two agents may give their messages the same identifier. */
const ownedId = (agent: string, id: string): string => `${agent}:${id}`;

const writingOf = (conversation: Conversation, agent: string): Writing => conversation.writings[agent] ?? { open: {} };

const withWriting = (conversation: Conversation, agent: string, writing: Writing): Conversation => ({
    ...conversation,
    writings: { ...conversation.writings, [agent]: writing }
});

/** Applies an event of the agent's run; an event of a run that reaches no agent only names the conversation. */
export function applyEvent(conversation: Conversation, event: RunEvent, agent?: string): Conversation {
    const saved = conversationEventOf(event);
    if (saved) return { ...conversation, id: saved.conversationId, title: saved.title, listed: saved.listed };
    if (agent === undefined) return conversation;
    if (event.type === 'RUN_STARTED') return withWriting(conversation, agent, { run: 'runId' in event ? event.runId : undefined, open: {} });
    if (event.type === 'TEXT_MESSAGE_START' && 'messageId' in event)
        return writeReply(stopThinking(conversation, agent), agent, { id: event.messageId, delta: '' });
    if ((event.type === 'TEXT_MESSAGE_CONTENT' || event.type === 'TEXT_MESSAGE_CHUNK') && 'delta' in event)
        return writeReply(stopThinking(conversation, agent), agent, { id: event.messageId, delta: event.delta });
    if (event.type === 'TOOL_CALL_START' && 'toolCallId' in event && typeof event.toolCallId === 'string') {
        const acting = withWriting(stopThinking(conversation, agent), agent, { ...writingOf(conversation, agent), open: {}, after: event.toolCallId });
        return followAction(acting, event, agent);
    }
    if (event.type === 'REASONING_MESSAGE_CONTENT' || event.type === 'REASONING_MESSAGE_CHUNK' || event.type === 'REASONING_MESSAGE_END')
        return followReasoning(conversation, event, agent);
    if (event.type === 'RUN_ERROR' && 'message' in event) return { ...conversation, failures: { ...conversation.failures, [agent]: event.message } };
    if (event.type === 'RUN_FINISHED') return finishActions(conversation, agent);
    return followAction(conversation, event, agent);
}

/** Where the agent's reply being written starts: after what Marie last sent it, or after her answer. */
export function replyStart(conversation: Conversation, agent: string): number {
    return conversation.replyFrom[agent] ?? lastQuestionIndex(conversation) + 1;
}

/** Changes the messages the agent wrote in its reply being written. */
function changeReplies(conversation: Conversation, agent: string, change: (message: ChatMessage) => ChatMessage): Conversation {
    const from = replyStart(conversation, agent);
    return { ...conversation, messages: conversation.messages.map((m, i) => (i >= from && m.agent === agent ? change(m) : m)) };
}

const changeAt = (conversation: Conversation, index: number, change: (message: ChatMessage) => ChatMessage): Conversation => ({
    ...conversation,
    messages: conversation.messages.map((m, i) => (i === index ? change(m) : m))
});

// A followed reply starts again from its first event: the action is found by the agent's call within its reply, since
// the chat keeps it under an identifier of its own. Shown under one of the web app's own, since an agent may number
// its calls afresh on every run.
function followAction(conversation: Conversation, event: RunEvent, agent: string): Conversation {
    if (!('toolCallId' in event) || typeof event.toolCallId !== 'string' || asksPerson(event)) return conversation;
    const { toolCallId } = event;
    const from = replyStart(conversation, agent);
    const index = conversation.messages.findIndex((m, i) => i >= from && m.agent === agent && m.action?.toolCallId === toolCallId);
    const changeAction = (change: (action: StoredAction) => StoredAction) =>
        changeAt(conversation, index, m => (m.action ? { ...m, action: change(m.action) } : m));
    if (event.type === 'TOOL_CALL_START' && 'toolCallName' in event) {
        const action = { toolCallId, tool: String(event.toolCallName), input: '' };
        if (index < 0)
            return { ...conversation, messages: [...conversation.messages, { id: crypto.randomUUID(), role: 'assistant', text: '', agent, action }] };
        return changeAction(started => ({ ...started, input: '' }));
    }
    if (index < 0) return conversation;
    if (event.type === 'TOOL_CALL_ARGS' && 'delta' in event) return changeAction(action => ({ ...action, input: action.input + event.delta }));
    if (event.type === 'TOOL_CALL_RESULT' && 'content' in event) return changeAction(action => ({ ...action, result: resultText(event.content) }));
    return conversation;
}

/** The reply finished: an action without a result is done all the same, since an agent need not stream one. */
function finishActions(conversation: Conversation, agent: string): Conversation {
    return changeReplies(conversation, agent, m =>
        m.action && m.action.result === undefined && !m.action.failed ? { ...m, action: { ...m.action, finished: true as const } } : m
    );
}

/** A result is text, or parts whose text is kept. */
function resultText(content: unknown): string {
    if (typeof content === 'string') return content;
    if (!Array.isArray(content)) return '';
    return content.map(part => (typeof part === 'object' && part !== null && 'text' in part && typeof part.text === 'string' ? part.text : '')).join('');
}

/**
 * Same as the chat's: set apart from the text of a message under the same identifier, and from a reasoning of another
 * run, since an agent may number its reasoning afresh on every run.
 */
const reasoningId = (run: string, messageId: string): string => `${messageId}~${run}~reasoning`;

/** Adds to the agent's reasoning; first met in the run followed, it is rewritten from its start, after what came before. */
function followReasoning(conversation: Conversation, event: RunEvent, agent: string): Conversation {
    const writing = writingOf(conversation, agent);
    const messageId = 'messageId' in event && typeof event.messageId === 'string' ? event.messageId : writing.reasoning;
    if (messageId === undefined) return conversation;
    const after = reasoningId(writing.run ?? '', messageId);
    const id = ownedId(agent, after);
    const index = conversation.messages.findIndex((m, i) => i >= replyStart(conversation, agent) && m.id === id);
    const changeReasoning = (from: Conversation, change: (reasoning: StoredReasoning) => StoredReasoning) =>
        changeAt(from, index, m => (m.reasoning ? { ...m, reasoning: change(m.reasoning) } : m));
    if (event.type === 'REASONING_MESSAGE_END') return index < 0 ? conversation : changeReasoning(conversation, r => ({ ...r, ended: true }));
    const delta = 'delta' in event && typeof event.delta === 'string' ? event.delta : '';
    const met = writing.thought?.[id] === true;
    if (!met && !delta) return withWriting(conversation, agent, { ...writing, reasoning: messageId });
    const next = withWriting(
        conversation,
        agent,
        met ? { ...writing, reasoning: messageId } : { ...writing, open: {}, after, thought: { ...writing.thought, [id]: true as const }, reasoning: messageId }
    );
    if (index < 0) return { ...next, messages: [...next.messages, { id, role: 'assistant', text: '', agent, reasoning: { text: delta } }] };
    return changeReasoning(next, r => ({ text: (met ? r.text : '') + delta }));
}

/** The agent writes or acts: it no longer thinks, even without saying so, as a reasoning streamed in chunks never does. */
function stopThinking(conversation: Conversation, agent: string): Conversation {
    return changeReplies(conversation, agent, m => (m.reasoning && !m.reasoning.ended ? { ...m, reasoning: { ...m.reasoning, ended: true as const } } : m));
}

/** Adds to the message the agent goes on in; first written in the run followed, it is rewritten from its start. */
function writeReply(conversation: Conversation, agent: string, piece: { id: string; delta: string }): Conversation {
    const current = writingOf(conversation, agent);
    const goneOn = current.open[piece.id];
    const id = goneOn ?? ownedId(agent, current.after ? `${piece.id}~${current.after}` : piece.id);
    const written = withWriting(conversation, agent, { ...current, open: { ...current.open, [piece.id]: id } });
    const index = written.messages.findIndex(m => m.id === id);
    if (index < 0) return { ...written, messages: [...written.messages, { id, role: 'assistant', text: piece.delta, agent }] };
    return changeAt(written, index, m => ({ ...m, text: (goneOn ? m.text : '') + piece.delta }));
}
