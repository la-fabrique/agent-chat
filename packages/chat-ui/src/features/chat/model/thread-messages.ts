// Conversation as assistant-ui sees it: Marie's messages, the agent's replies and questions. A reply not written yet still has
// its place, so that its progress or its failure shows below the last message. Stable identifiers: a piece that
// arrives does not recreate the block already shown.
import type { ThreadMessageLike } from '@assistant-ui/react';
import { type Conversation, isWaiting } from './conversation.ts';

/** A question of the agent: `waiting` while Marie can still answer it. */
export type ThreadQuestion = { choices: string[]; answer?: string; waiting: boolean };

/** `failure`: what the agent said when the reply failed; `last`: the reply Marie can ask again. */
export type ThreadItem =
    | { id: string; role: 'user'; text: string }
    | { id: string; role: 'assistant'; text: string; running: boolean; last: boolean; failure?: string; question?: ThreadQuestion };

const PENDING_REPLY = 'pending-reply';

export function threadItemsOf(conversation: Conversation, streaming: boolean): ThreadItem[] {
    const { messages, failure, replyFrom } = conversation;
    const sent = messages.at(-1);
    const replied =
        replyFrom === undefined ? sent?.role !== 'user' && sent?.question?.answer === undefined : messages.slice(replyFrom).some(m => m.role === 'assistant');
    const waitingForReply = !replied && (streaming || !!failure);
    const shown = waitingForReply ? [...messages, { id: PENDING_REPLY, role: 'assistant' as const, text: '' }] : messages;
    return shown.map((message, i): ThreadItem => {
        if (message.role === 'user') return { id: message.id, role: 'user', text: message.text };
        const last = i === shown.length - 1;
        const question = message.question && { ...message.question, waiting: isWaiting(conversation, message.id) };
        return {
            id: message.id,
            role: 'assistant',
            text: message.text,
            running: streaming && last,
            last,
            ...(last && failure ? { failure } : {}),
            ...(question ? { question } : {})
        };
    });
}

export function toThreadMessage(item: ThreadItem): ThreadMessageLike {
    if (item.role === 'user') return { id: item.id, role: 'user', content: [{ type: 'text', text: item.text }] };
    return {
        id: item.id,
        role: 'assistant',
        content: item.text ? [{ type: 'text', text: item.text }] : [],
        status: item.running ? { type: 'running' } : { type: 'complete', reason: 'unknown' }
    };
}

/** Text typed by Marie, without the blanks around it: an empty message is not sent. */
export function typedText(content: readonly { type: string; text?: string }[]): string {
    return content
        .map(part => (part.type === 'text' ? (part.text ?? '') : ''))
        .join('')
        .trim();
}
