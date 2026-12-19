// What one agent of a conversation reads of it. Its own turns stay messages: the messages the person named it in, its
// opening message, its replies and its questions. The turns it did not take part in, the person's messages for others
// and the other agents' replies, are quoted in the next message it answers, each with its author: an agent that keeps
// its own session reads only the last messages of a run, and a reply handed over as a message would pass for its own.
// Only text is quoted: the other agents' actions, reasoning, questions and opening messages stay out.
import { type ChatMessage, isWaiting } from './message.ts';

/** `quoted`: the turns to quote before a message the person wrote for the agent. `waiting`: a question still open. */
export type AgentTurn = { message: ChatMessage; quoted: ChatMessage[]; waiting: boolean };

/** `unread`: the turns no message of the person for the agent has quoted yet. */
export type AgentView = { turns: AgentTurn[]; unread: ChatMessage[] };

const isOwn = (message: ChatMessage, agent: string): boolean =>
    message.role === 'user' && !message.opening ? (message.to ?? []).includes(agent) : message.agent === agent;

/** A reply stopped before its first word says nothing to quote. */
const isQuoted = (message: ChatMessage): boolean => !message.opening && !message.question && (message.text !== '' || !!message.files?.length);

/**
 * An opening message quotes nothing: its agent gets it alone. The greetings written meanwhile are quoted in the first
 * message the person writes to the agent.
 */
export function viewFor(history: ChatMessage[], agent: string): AgentView {
    const turns: AgentTurn[] = [];
    let unread: ChatMessage[] = [];
    history.forEach((message, index) => {
        if (message.action || message.reasoning) return;
        if (!isOwn(message, agent)) {
            if (isQuoted(message)) unread.push(message);
            return;
        }
        const answers = message.role === 'user' && !message.opening;
        turns.push({ message, quoted: answers ? unread : [], waiting: isWaiting(history, index) });
        if (answers) unread = [];
    });
    return { turns, unread };
}

export type QuotedTurn = { author: string; text: string };

/**
 * One line per turn, a JSON object: a line break or an author's name written inside a quoted text stays inside its
 * string and cannot pass for another turn.
 */
export function quoteBlock(turns: QuotedTurn[]): string {
    return [
        '[Earlier turns of this conversation that you did not take part in, one JSON object per line]',
        ...turns.map(({ author, text }) => JSON.stringify({ author, text })),
        '[End of the earlier turns]'
    ].join('\n');
}
