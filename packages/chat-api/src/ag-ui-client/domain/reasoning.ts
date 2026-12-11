// The agent's reasoning, as AG-UI streams it: messages of their own, in pieces, or in chunks that may leave out the
// message they go on after the first. Only its text counts: an encrypted value is the agent's own artefact, unreadable
// by the person.
import type { RunEvent } from './run.ts';

/** `messageId` undefined: a chunk that goes on the last reasoning message. */
export type ReasoningEvent = { kind: 'text'; messageId: string | undefined; delta: string } | { kind: 'end'; messageId: string };

/** A piece of reasoning text, or the end of a reasoning message; undefined for any other event. */
export function reasoningEvent(event: RunEvent): ReasoningEvent | undefined {
    const { messageId, delta } = event;
    if (event.type === 'REASONING_MESSAGE_CONTENT' && typeof messageId === 'string' && typeof delta === 'string') return { kind: 'text', messageId, delta };
    if (event.type === 'REASONING_MESSAGE_CHUNK' && typeof delta === 'string')
        return { kind: 'text', messageId: typeof messageId === 'string' ? messageId : undefined, delta };
    if (event.type === 'REASONING_MESSAGE_END' && typeof messageId === 'string') return { kind: 'end', messageId };
    return undefined;
}
