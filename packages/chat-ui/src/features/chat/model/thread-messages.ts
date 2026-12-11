// Conversation as assistant-ui sees it: Marie's messages, the agent's replies, questions, actions and reasoning. A reply not written
// yet still has its place, so that its progress or its failure shows below the last message. Stable identifiers: a
// piece that arrives does not recreate the block already shown, and actions in a row share the block of the first.
import type { ThreadMessageLike } from '@assistant-ui/react';
import type { StoredFile, StoredMessage } from '../../../shared/api/types.ts';
import { type Conversation, isWaiting, replyStart } from './conversation.ts';

/** A question of the agent: `waiting` while Marie can still answer it. */
export type ThreadQuestion = { choices: string[]; answer?: string; waiting: boolean };

/**
 * Without a result, an action runs while its reply is written, is done once the reply finished, did not work once it
 * failed, and was interrupted otherwise. `key`: the agent's call and how many times the conversation met it before,
 * since an agent may number its calls afresh on every run; the same while the reply is followed and once the chat
 * kept it.
 */
export type ActionState = 'running' | 'done' | 'failed' | 'interrupted';
export type ThreadAction = { key: string; tool: string; input: string; result?: string; state: ActionState };

/** What the agent thought; `thinking` while it still thinks in the reply being written. */
export type ThreadReasoning = { text: string; thinking: boolean };

/** `failure`: what the agent said when the reply failed; `last`: the reply Marie can ask again. */
export type ThreadItem =
    | { id: string; role: 'user'; text: string; files?: StoredFile[] }
    | {
          id: string;
          role: 'assistant';
          text: string;
          running: boolean;
          last: boolean;
          failure?: string;
          question?: ThreadQuestion;
          actions?: ThreadAction[];
          reasoning?: ThreadReasoning;
      };

type Shown =
    | Omit<StoredMessage, 'reasoning'>
    | { id: string; role: 'assistant'; text: string; actions: ThreadAction[] }
    | { id: string; role: 'assistant'; text: string; reasoning: ThreadReasoning };

const PENDING_REPLY = 'pending-reply';

export function threadItemsOf(conversation: Conversation, streaming: boolean): ThreadItem[] {
    const { messages, failure, replyFrom } = conversation;
    const sent = messages.at(-1);
    const replied =
        replyFrom === undefined ? sent?.role !== 'user' && sent?.question?.answer === undefined : messages.slice(replyFrom).some(m => m.role === 'assistant');
    const waitingForReply = !replied && (streaming || !!failure);
    const pending: Shown[] = waitingForReply ? [{ id: PENDING_REPLY, role: 'assistant', text: '' }] : [];
    const shown = [...withActionsInRows(conversation, streaming), ...pending];
    return shown.map((message, i): ThreadItem => {
        if (message.role === 'user')
            return { id: message.id, role: 'user', text: message.text, ...('files' in message && message.files ? { files: message.files } : {}) };
        const last = i === shown.length - 1;
        const question = 'question' in message && message.question && { ...message.question, waiting: isWaiting(conversation, message.id) };
        return {
            id: message.id,
            role: 'assistant',
            text: message.text,
            running: streaming && last,
            last,
            ...(last && failure ? { failure } : {}),
            ...(question ? { question } : {}),
            ...('actions' in message ? { actions: message.actions } : {}),
            ...('reasoning' in message ? { reasoning: message.reasoning } : {})
        };
    });
}

/**
 * The messages, each run of actions in a row gathered under the identifier of its first one. A reasoning not ended is
 * still thinking only in the reply being written: a stopped or failed reply ended it.
 */
function withActionsInRows(conversation: Conversation, streaming: boolean): Shown[] {
    const from = replyStart(conversation);
    const shown: Shown[] = [];
    const met = new Map<string, number>();
    conversation.messages.forEach((message, index) => {
        if (message.reasoning) {
            const thinking = !message.reasoning.ended && index >= from && streaming && !conversation.failure;
            shown.push({ id: message.id, role: 'assistant', text: '', reasoning: { text: message.reasoning.text, thinking } });
            return;
        }
        if (!message.action) {
            shown.push(message);
            return;
        }
        const { toolCallId, tool, input, result, failed, finished } = message.action;
        const times = met.get(toolCallId) ?? 0;
        met.set(toolCallId, times + 1);
        const unfinished: ActionState = index < from ? 'interrupted' : conversation.failure ? 'failed' : streaming ? 'running' : 'interrupted';
        const state: ActionState = result !== undefined || finished ? 'done' : failed ? 'failed' : unfinished;
        const action: ThreadAction = { key: `${toolCallId}#${times}`, tool, input, state, ...(result !== undefined ? { result } : {}) };
        const previous = shown.at(-1);
        if (previous && 'actions' in previous) previous.actions.push(action);
        else shown.push({ id: message.id, role: 'assistant', text: '', actions: [action] });
    });
    return shown;
}

export function toThreadMessage(item: ThreadItem): ThreadMessageLike {
    if (item.role === 'user') return { id: item.id, role: 'user', content: item.text ? [{ type: 'text', text: item.text }] : [] };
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
