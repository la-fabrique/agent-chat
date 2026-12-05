// Conversation shown, built from the AG-UI events of the replies or from the messages the chat keeps. A followed reply
// starts again from its first event: each event rewrites the agent's message it names instead of adding to it twice.
import type { ConversationEvent, RunEvent, StoredMessage } from '../../../shared/api/types.ts';

export type ChatMessage = StoredMessage;

/**
 * `threadId` is chosen by the web app before the first message; `id` is known once the chat saved the conversation,
 * when the agent started its first reply. `failure` is what the agent said when its last reply failed. `replyFrom`:
 * where the reply to what Marie last sent starts in `messages`, since the agent may have written after its question
 * before she answered it; unknown in a reopened conversation.
 */
export type Conversation = { threadId: string; id?: string; title?: string; messages: ChatMessage[]; failure?: string; replyFrom?: number };

export const newConversation = (): Conversation => ({ threadId: crypto.randomUUID(), messages: [] });

export const fromHistory = (id: string, title: string, messages: ChatMessage[]): Conversation => ({ threadId: id, id, title, messages });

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

export function addQuestion(conversation: Conversation, question: { id: string; text: string }): Conversation {
    const messages: ChatMessage[] = [...conversation.messages, { ...question, role: 'user' }];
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
    if (saved) return { ...conversation, id: saved.conversationId, title: saved.title };
    if (event.type === 'TEXT_MESSAGE_START' && 'messageId' in event) return writeReply(conversation, event.messageId, () => '');
    if ((event.type === 'TEXT_MESSAGE_CONTENT' || event.type === 'TEXT_MESSAGE_CHUNK') && 'delta' in event)
        return writeReply(conversation, event.messageId, text => text + event.delta);
    if (event.type === 'RUN_ERROR' && 'message' in event) return { ...conversation, failure: event.message };
    return conversation;
}

function writeReply(conversation: Conversation, messageId: string, write: (text: string) => string): Conversation {
    const messages = conversation.messages;
    const index = messages.findIndex(m => m.id === messageId);
    if (index < 0) return { ...conversation, messages: [...messages, { id: messageId, role: 'assistant', text: write('') }] };
    return { ...conversation, messages: messages.map((m, i) => (i === index ? { ...m, text: write(m.text) } : m)) };
}
