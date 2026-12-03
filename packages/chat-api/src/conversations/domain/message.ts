// Messages of a conversation as the chat keeps them: the person's messages and the agent's replies, text only. The
// agent receives them all on every run, so what the chat keeps is what the agent knows of the conversation.
import { ChatError } from '../../shared/errors.ts';

export type ChatMessage = { id: string; role: 'user' | 'assistant'; text: string };

/** The person's message that starts a run, and the conversation the agent receives with it. */
export type Turn = { question: ChatMessage; history: ChatMessage[] };

/**
 * A message the chat does not know yet is a new one. The person's last message, sent again, asks for a new reply:
 * the replies that followed it go away, and the agent gets the message under `resentId`, because an agent that keeps
 * its own history takes a message id it already answered as history, with nothing new to answer. Any other known
 * message would rewrite the past, which the chat refuses.
 */
export function turnOf(stored: ChatMessage[], sent: { id: string; text: string }, resentId: string): Turn {
    const index = stored.findIndex(m => m.id === sent.id);
    if (index === -1) {
        if (!sent.id || !sent.text.trim()) throw new ChatError('empty_message');
        const question: ChatMessage = { id: sent.id, role: 'user', text: sent.text };
        return { question, history: [...stored, question] };
    }
    const question = stored[index];
    if (question?.role !== 'user' || stored.findLastIndex(m => m.role === 'user') !== index) throw new ChatError('invalid_run');
    return { question, history: [...stored.slice(0, index), { ...question, id: resentId }] };
}

/** Replies of one run, by message: an agent may write several text messages in a run. */
export type Replies = Map<string, string>;

export function addToReply(replies: Replies, messageId: string, delta: string): void {
    replies.set(messageId, (replies.get(messageId) ?? '') + delta);
}

export const repliesOf = (replies: Replies): ChatMessage[] => [...replies].map(([id, text]) => ({ id, role: 'assistant', text }));
