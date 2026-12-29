// Conversation as assistant-ui sees it: Marie's messages, each agent's replies, questions, actions and reasoning. A
// reply not written yet still has its place, so that its progress or its failure shows below the last message. Stable identifiers: a
// piece that arrives does not recreate the block already shown, and actions in a row share the block of the first.
import type { ThreadMessageLike } from '@assistant-ui/react';
import type { ConversationAgent, StoredFile, StoredMessage } from '../../../shared/api/types.ts';
import { type AgentIdentity, identityOf } from './agent-identity.ts';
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

/**
 * `to`: the names of the agents Marie's message named. `agent`: the agent that wrote the reply, `agentName` the name
 * the conversation shows for it; `failure`: what the agent said when its reply failed; `last`: the end of the agent's
 * reply to the last message, which Marie can ask again.
 */
export type ThreadItem =
    | { id: string; role: 'user'; text: string; files?: StoredFile[]; to: ConversationAgent[] }
    | {
          id: string;
          role: 'assistant';
          agent: string;
          agentName?: string;
          identity: AgentIdentity;
          text: string;
          running: boolean;
          last: boolean;
          failure?: string;
          question?: ThreadQuestion;
          actions?: ThreadAction[];
          reasoning?: ThreadReasoning;
      };

/** A message in its place in the thread; `current`: written in reply to what Marie last sent. */
type Placed = { message: StoredMessage; current: boolean };

type Shown =
    | Omit<StoredMessage, 'reasoning'>
    | { id: string; role: 'assistant'; agent?: string; text: string; actions: ThreadAction[] }
    | { id: string; role: 'assistant'; agent?: string; text: string; reasoning: ThreadReasoning };

const PENDING_REPLY = 'pending-reply';

/** `writing`: the agents whose reply is being written. */
export function threadItemsOf(conversation: Conversation, writing: string[]): ThreadItem[] {
    const shown = withActionsInRows(conversation, inThreadOrder(conversation, writing), writing);
    const lastQuestion = shown.findLastIndex(m => m.role === 'user');
    return shown.map((message, i): ThreadItem => {
        if (message.role === 'user') {
            const to = ('to' in message ? (message.to ?? []) : []).flatMap(named => conversation.agents.find(a => a.agent === named) ?? []);
            return { id: message.id, role: 'user', text: message.text, to, ...('files' in message && message.files ? { files: message.files } : {}) };
        }
        const agent = message.agent ?? '';
        const last = i > lastQuestion && !shown.slice(i + 1).some(m => m.agent === message.agent);
        const failure = last ? conversation.failures[agent] : undefined;
        const question = 'question' in message && message.question && { ...message.question, waiting: isWaiting(conversation, message.id) };
        return {
            id: message.id,
            role: 'assistant',
            agent,
            agentName: conversation.agents.find(a => a.agent === agent)?.name,
            identity: identityOf(conversation.agents, agent),
            text: message.text,
            running: last && writing.includes(agent),
            last,
            ...(failure ? { failure } : {}),
            ...(question ? { question } : {}),
            ...('actions' in message ? { actions: message.actions } : {}),
            ...('reasoning' in message ? { reasoning: message.reasoning } : {})
        };
    });
}

/**
 * The messages, the replies to Marie's last message gathered by agent in the order she named them, whatever the order
 * their pieces arrived in. An agent that has not written yet has its place while its reply is awaited, or once its
 * reply to what Marie last sent failed: a failure to what she sent before stays out of her new message.
 */
function inThreadOrder(conversation: Conversation, writing: string[]): Placed[] {
    const { messages, failures } = conversation;
    const placed = messages.map((message, index): Placed => ({ message, current: index >= replyStart(conversation, message.agent ?? '') }));
    const last = messages.findLastIndex(m => m.role === 'user');
    const failedLast = Object.keys(failures).filter(agent => replyStart(conversation, agent) > last);
    const awaited = [...new Set([...writing, ...failedLast])].filter(agent => !placed.some(p => p.current && p.message.agent === agent));
    const pending = awaited.map((agent): Placed => ({ message: { id: `${PENDING_REPLY}:${agent}`, role: 'assistant', text: '', agent }, current: true }));
    const named = messages[last]?.to ?? [];
    const rank = ({ message }: Placed) => {
        const index = named.indexOf(message.agent ?? '');
        return index < 0 ? named.length : index;
    };
    const replies = [...placed.slice(last + 1), ...pending].sort((a, b) => rank(a) - rank(b));
    return [...placed.slice(0, last + 1), ...replies];
}

/**
 * Each run of actions in a row of one agent gathered under the identifier of its first one. A reasoning not ended is
 * still thinking only in the reply being written: a stopped or failed reply ended it.
 */
function withActionsInRows(conversation: Conversation, placed: Placed[], writing: string[]): Shown[] {
    const shown: Shown[] = [];
    const met = new Map<string, number>();
    for (const { message, current } of placed) {
        const agent = message.agent ?? '';
        const failed = conversation.failures[agent] !== undefined;
        const written = current && writing.includes(agent);
        if (message.reasoning) {
            const thinking = !message.reasoning.ended && written && !failed;
            shown.push({ id: message.id, role: 'assistant', agent: message.agent, text: '', reasoning: { text: message.reasoning.text, thinking } });
            continue;
        }
        if (!message.action) {
            shown.push(message);
            continue;
        }
        const { toolCallId, tool, input, result } = message.action;
        const key = `${agent}:${toolCallId}`;
        const times = met.get(key) ?? 0;
        met.set(key, times + 1);
        const unfinished: ActionState = current && failed ? 'failed' : written ? 'running' : 'interrupted';
        const state: ActionState = result !== undefined || message.action.finished ? 'done' : message.action.failed ? 'failed' : unfinished;
        const action: ThreadAction = { key: `${key}#${times}`, tool, input, state, ...(result !== undefined ? { result } : {}) };
        const previous = shown.at(-1);
        if (previous && 'actions' in previous && previous.agent === message.agent) previous.actions.push(action);
        else shown.push({ id: message.id, role: 'assistant', agent: message.agent, text: '', actions: [action] });
    }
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
