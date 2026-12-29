// The agents a message names: the ones of the conversation whose full name follows an @ in the text, chosen in the list
// or typed by hand. An agent still writing its reply cannot be named.
import type { AgentChoice, ConversationAgent } from '../../../shared/api/types.ts';

export const SIGN = '@';
const isInWord = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}_]/u.test(char);

export const mentionOf = (name: string) => `${SIGN}${name}`;

/** The agent whose full name starts the text; the longest name when one starts another ("Leave", "Leave abroad"). */
function agentAtStart(text: string, agents: ConversationAgent[]): ConversationAgent | undefined {
    return agents
        .filter(({ name }) => name && text.startsWith(name) && !isInWord(text[name.length]))
        .reduce<ConversationAgent | undefined>((longest, agent) => (longest && longest.name.length >= agent.name.length ? longest : agent), undefined);
}

type Mention = { start: number; end: number; agent: ConversationAgent };

function mentionsIn(text: string, agents: ConversationAgent[]): Mention[] {
    return [...text.matchAll(/@/g)].flatMap(({ index: start }) => {
        const agent = isInWord(text[start - 1]) ? undefined : agentAtStart(text.slice(start + SIGN.length), agents);
        return agent ? [{ start, end: start + mentionOf(agent.name).length, agent }] : [];
    });
}

/** The agents named, in the order of the text. */
export function namedAgents(text: string, agents: ConversationAgent[]): ConversationAgent[] {
    return [...new Set(mentionsIn(text, agents).map(({ agent }) => agent))];
}

const around = (index: number, mentions: Mention[]) => mentions.find(({ start, end }) => start <= index && index < end);

/** Where the name this character belongs to stands in the text, its @ included. */
export const mentionAround = (index: number, text: string, agents: ConversationAgent[]) => around(index, mentionsIn(text, agents));

/** The text without the names of this agent, nor the space that follows each. */
export function withoutMentions(text: string, agent: string, agents: ConversationAgent[]): string {
    return mentionsIn(text, agents)
        .filter(mention => mention.agent.agent === agent)
        .reduceRight((left, { start, end }) => left.slice(0, start) + left.slice(left[end] === ' ' ? end + 1 : end), text);
}

/** Where the @ before the cursor stands, -1 without one. */
export const signBefore = (cursor: number, text: string) => text.slice(0, cursor).lastIndexOf(SIGN);

const elsewhere = (typedAt: number, mentions: Mention[]) => mentions.filter(({ start }) => start !== typedAt).map(({ agent }) => agent.agent);

/** The agents the text names, but for the name being typed at the cursor. */
export function namedElsewhere(text: string, cursor: number, agents: ConversationAgent[]): string[] {
    return elsewhere(signBefore(cursor, text), mentionsIn(text, agents));
}

/** `agent`: the one this piece of the text names. */
type TextPiece = { start: number; text: string; agent?: ConversationAgent };

/** The whole text, cut around the names of agents. */
export function piecesOf(text: string, agents: ConversationAgent[]): TextPiece[] {
    const pieces: TextPiece[] = [];
    let from = 0;
    for (const { start, end, agent } of mentionsIn(text, agents)) {
        if (start < from) continue;
        pieces.push({ start: from, text: text.slice(from, start) }, { start, text: text.slice(start, end), agent });
        from = end;
    }
    return [...pieces, { start: from, text: text.slice(from) }].filter(piece => piece.text);
}

/** `byDefault`: the agent a message that names none goes to, when there is one. */
export type Mentionable = { agents: ConversationAgent[]; byDefault?: ConversationAgent; busy: string[]; addable: AgentChoice[] };

/** The agents a message goes to: with a single agent, nothing has to be named. */
export function recipientsOf(text: string, { agents, byDefault, busy }: Omit<Mentionable, 'addable'>): string[] {
    if (agents.length === 1) return agents.map(({ agent }) => agent);
    const named = namedAgents(text, agents);
    const asked = named.length || !byDefault ? named : [byDefault];
    return asked.map(({ agent }) => agent).filter(agent => !busy.includes(agent));
}

/** The agents the text names that will not get the message, still writing their reply. */
export function busyNamed(text: string, { agents, busy }: Pick<Mentionable, 'agents' | 'busy'>): ConversationAgent[] {
    return agents.length > 1 ? namedAgents(text, agents).filter(({ agent }) => busy.includes(agent)) : [];
}

/**
 * The agents offered for what follows the @: the ones that can be named, the ones still writing, and the ones to add.
 * A message reaches a single agent without naming it: it is not offered, nor are the ones already `named`.
 */
export function mentionsFor(query: string, { agents, busy, addable }: Mentionable, named: string[]) {
    const typed = query.toLowerCase();
    const matches = ({ name }: ConversationAgent) => name.toLowerCase().startsWith(typed) || name.toLowerCase().includes(` ${typed}`);
    const held = agents.length > 1 ? agents.filter(agent => matches(agent) && !named.includes(agent.agent)) : [];
    return {
        free: held.filter(({ agent }) => !busy.includes(agent)),
        writing: held.filter(({ agent }) => busy.includes(agent)),
        addable: addable.filter(matches)
    };
}

/**
 * The name being typed after an @ before the cursor, spaces included. None once no agent matches it, or once a full
 * name leaves nothing to choose, followed by something else or not: Enter then sends the message instead of choosing in the list.
 */
export function mentionTyped(text: string, cursor: number, mentionable: Mentionable): { query: string; offset: number; endOffset: number } | null {
    const offset = signBefore(cursor, text);
    if (offset < 0 || isInWord(text[offset - 1])) return null;
    const mentions = mentionsIn(text, mentionable.agents);
    if ((around(offset, mentions)?.end ?? 0) > cursor) return null;
    const query = text.slice(offset + SIGN.length, cursor);
    const complete = agentAtStart(query, mentionable.agents);
    if (complete && query.length > complete.name.length) return null;
    const { free, writing, addable } = mentionsFor(query, mentionable, elsewhere(offset, mentions));
    const offered = [...free, ...writing, ...addable].filter(({ agent }) => agent !== complete?.agent);
    return offered.length ? { query, offset, endOffset: cursor } : null;
}
