// Conversation shown, built from the AG-UI events of the replies or from the messages the chat keeps. A followed reply
// starts again from its first event: each event rewrites the agent's message it names instead of adding to it twice.
// What the agent writes after a call or a reasoning, even in a message it began before, goes after it, under an id the
// chat derives the same way: the agent's message and call, or reasoning. A reasoning, under an id derived from the
// agent's and the run, shows only once it has text Marie can read, and ends once the agent writes or acts.
import type { ConversationEvent, RunEvent, StoredAction, StoredFile, StoredMessage, StoredReasoning } from '../../../shared/api/types.ts';

export type ChatMessage = StoredMessage;

/**
 * `threadId` is chosen by the web app before the first message; `id` is known once the chat saved the conversation,
 * when the agent started its first reply. `failure` is what the agent said when its last reply failed. `replyFrom`:
 * where the reply to what Marie last sent starts in `messages`, since the agent may have written after its question
 * before she answered it; unknown in a reopened conversation.
 */
export type Conversation = {
    threadId: string;
    id?: string;
    title?: string;
    messages: ChatMessage[];
    failure?: string;
    replyFrom?: number;
    writing?: Writing;
    /** In Marie's list: once she wrote in it. */
    listed?: boolean;
};

/**
 * In the run followed: the run, the message each of the agent's messages goes on in, the agent's last call or
 * reasoning, the reasoning met so far and the last one, which a chunk without its message goes on.
 */
type Writing = { run?: string; open: Record<string, string>; after?: string; thought?: Record<string, true>; reasoning?: string };

export const newConversation = (): Conversation => ({ threadId: crypto.randomUUID(), messages: [] });

export const fromHistory = (id: string, title: string, messages: ChatMessage[]): Conversation => ({ threadId: id, id, title, messages, listed: true });

/**
 * Marie has written in the conversation, or answered a question the agent asked in its greeting: an agent that speaks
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

/** A question waits for Marie until she answers it or writes a new message instead. */
export function isWaiting(conversation: Conversation, questionId: string): boolean {
    const index = conversation.messages.findIndex(m => m.id === questionId);
    const question = conversation.messages[index]?.question;
    return !!question && question.answer === undefined && !conversation.messages.slice(index + 1).some(m => m.role === 'user');
}

export function addAnswer(conversation: Conversation, questionId: string, choice: string): Conversation {
    const messages = conversation.messages.map(m => (m.id === questionId && m.question ? { ...m, question: { ...m.question, answer: choice } } : m));
    return { ...conversation, failure: undefined, messages, replyFrom: messages.length };
}

/** The files of a message Marie just sent are shown at once; the chat gives them their identifiers once it kept them. */
export function addQuestion(conversation: Conversation, question: { id: string; text: string; files?: StoredFile[] }): Conversation {
    const { files, ...sent } = question;
    const messages: ChatMessage[] = [...conversation.messages, { ...sent, role: 'user', ...(files?.length ? { files } : {}) }];
    return { ...conversation, failure: undefined, messages, replyFrom: messages.length };
}

/** The person's message the agent never received leaves the conversation. */
export function dropQuestion(conversation: Conversation, questionId: string): Conversation {
    return { ...conversation, messages: conversation.messages.filter(m => m.id !== questionId) };
}

/** A new reply to the last message replaces the replies that followed it. */
export function forgetLastReplies(conversation: Conversation): Conversation {
    const last = conversation.messages.findLastIndex(m => m.role === 'user');
    return { ...conversation, failure: undefined, messages: conversation.messages.slice(0, last + 1), replyFrom: last + 1 };
}

/** A new reply to the last message, unless Marie answered a question since: the agent may already have acted on it. */
export function canAskAgain(conversation: Conversation): boolean {
    const last = conversation.messages.findLastIndex(m => m.role === 'user');
    return last !== -1 && !conversation.messages.slice(last + 1).some(m => m.question?.answer !== undefined);
}

export function lastQuestion(conversation: Conversation): ChatMessage | undefined {
    return conversation.messages.findLast(m => m.role === 'user');
}

/** RUN_FINISHED or RUN_ERROR: the run ended on the agent's side, nothing more is to be followed. */
export const endsRun = (event: RunEvent): boolean => event.type === 'RUN_FINISHED' || event.type === 'RUN_ERROR';

export function conversationEventOf(event: RunEvent): ConversationEvent | undefined {
    if (event.type !== 'CUSTOM' || !('name' in event) || event.name !== CONVERSATION_EVENT) return undefined;
    return event.value as ConversationEvent;
}

export function applyEvent(conversation: Conversation, event: RunEvent): Conversation {
    const saved = conversationEventOf(event);
    if (saved) return { ...conversation, id: saved.conversationId, title: saved.title, listed: saved.listed };
    if (event.type === 'RUN_STARTED') return { ...conversation, writing: { run: 'runId' in event ? event.runId : undefined, open: {} } };
    if (event.type === 'TEXT_MESSAGE_START' && 'messageId' in event) return writeReply(stopThinking(conversation), event.messageId, '');
    if ((event.type === 'TEXT_MESSAGE_CONTENT' || event.type === 'TEXT_MESSAGE_CHUNK') && 'delta' in event)
        return writeReply(stopThinking(conversation), event.messageId, event.delta);
    if (event.type === 'TOOL_CALL_START' && 'toolCallId' in event && typeof event.toolCallId === 'string')
        return followAction({ ...stopThinking(conversation), writing: { ...conversation.writing, open: {}, after: event.toolCallId } }, event);
    if (event.type === 'REASONING_MESSAGE_CONTENT' || event.type === 'REASONING_MESSAGE_CHUNK' || event.type === 'REASONING_MESSAGE_END')
        return followReasoning(conversation, event);
    if (event.type === 'RUN_ERROR' && 'message' in event) return { ...conversation, failure: event.message };
    if (event.type === 'RUN_FINISHED') return finishActions(conversation);
    return followAction(conversation, event);
}

/** Where the reply being written starts: after Marie's last message, or after her answer. */
export function replyStart(conversation: Conversation): number {
    return conversation.replyFrom ?? conversation.messages.findLastIndex(m => m.role === 'user') + 1;
}

// A followed reply starts again from its first event: the action is found by the agent's call within the reply, since
// the chat keeps it under an identifier of its own. Shown under one of the web app's own, since an agent may number
// its calls afresh on every run.
function followAction(conversation: Conversation, event: RunEvent): Conversation {
    if (!('toolCallId' in event) || typeof event.toolCallId !== 'string' || asksPerson(event)) return conversation;
    const { toolCallId } = event;
    const from = replyStart(conversation);
    const index = conversation.messages.findIndex((m, i) => i >= from && m.action?.toolCallId === toolCallId);
    if (event.type === 'TOOL_CALL_START' && 'toolCallName' in event) {
        const started: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'assistant',
            text: '',
            action: { toolCallId, tool: String(event.toolCallName), input: '' }
        };
        if (index < 0) return { ...conversation, messages: [...conversation.messages, started] };
        return changeAction(conversation, index, action => ({ ...action, input: '' }));
    }
    if (index < 0) return conversation;
    if (event.type === 'TOOL_CALL_ARGS' && 'delta' in event)
        return changeAction(conversation, index, action => ({ ...action, input: action.input + event.delta }));
    if (event.type === 'TOOL_CALL_RESULT' && 'content' in event)
        return changeAction(conversation, index, action => ({ ...action, result: resultText(event.content) }));
    return conversation;
}

/** The reply finished: an action without a result is done all the same, since an agent need not stream one. */
function finishActions(conversation: Conversation): Conversation {
    const from = replyStart(conversation);
    const messages = conversation.messages.map((m, i) =>
        i >= from && m.action && m.action.result === undefined && !m.action.failed ? { ...m, action: { ...m.action, finished: true as const } } : m
    );
    return { ...conversation, messages };
}

function changeAction(conversation: Conversation, index: number, change: (action: StoredAction) => StoredAction): Conversation {
    return { ...conversation, messages: conversation.messages.map((m, i) => (i === index && m.action ? { ...m, action: change(m.action) } : m)) };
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
function followReasoning(conversation: Conversation, event: RunEvent): Conversation {
    const writing = conversation.writing ?? { open: {} };
    const messageId = 'messageId' in event && typeof event.messageId === 'string' ? event.messageId : writing.reasoning;
    if (messageId === undefined) return conversation;
    const id = reasoningId(writing.run ?? '', messageId);
    const index = conversation.messages.findIndex((m, i) => i >= replyStart(conversation) && m.id === id);
    if (event.type === 'REASONING_MESSAGE_END') return index < 0 ? conversation : changeReasoning(conversation, index, r => ({ ...r, ended: true }));
    const delta = 'delta' in event && typeof event.delta === 'string' ? event.delta : '';
    const met = writing.thought?.[id] === true;
    if (!met && !delta) return { ...conversation, writing: { ...writing, reasoning: messageId } };
    const next = {
        ...conversation,
        writing: met
            ? { ...writing, reasoning: messageId }
            : { ...writing, open: {}, after: id, thought: { ...writing.thought, [id]: true as const }, reasoning: messageId }
    };
    if (index < 0) return { ...next, messages: [...next.messages, { id, role: 'assistant', text: '', reasoning: { text: delta } }] };
    return changeReasoning(next, index, r => ({ text: (met ? r.text : '') + delta }));
}

/** The agent writes or acts: it no longer thinks, even without saying so, as a reasoning streamed in chunks never does. */
function stopThinking(conversation: Conversation): Conversation {
    const from = replyStart(conversation);
    const messages = conversation.messages.map((m, i) =>
        i >= from && m.reasoning && !m.reasoning.ended ? { ...m, reasoning: { ...m.reasoning, ended: true as const } } : m
    );
    return { ...conversation, messages };
}

function changeReasoning(conversation: Conversation, index: number, change: (reasoning: StoredReasoning) => StoredReasoning): Conversation {
    return { ...conversation, messages: conversation.messages.map((m, i) => (i === index && m.reasoning ? { ...m, reasoning: change(m.reasoning) } : m)) };
}

/** Adds to the message the agent goes on in; first written in the run followed, it is rewritten from its start. */
function writeReply(conversation: Conversation, messageId: string, delta: string): Conversation {
    const current = conversation.writing ?? { open: {} };
    const goneOn = current.open[messageId];
    const id = goneOn ?? (current.after ? `${messageId}~${current.after}` : messageId);
    const writing = { ...current, open: { ...current.open, [messageId]: id } };
    const messages = conversation.messages;
    const index = messages.findIndex(m => m.id === id);
    if (index < 0) return { ...conversation, writing, messages: [...messages, { id, role: 'assistant', text: delta }] };
    const text = (goneOn ? (messages[index]?.text ?? '') : '') + delta;
    return { ...conversation, writing, messages: messages.map((m, i) => (i === index ? { ...m, text } : m)) };
}
