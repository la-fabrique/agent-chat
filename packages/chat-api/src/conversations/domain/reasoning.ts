// What the agent thinks during a reply, kept to show the person why it answers as it does, at the place it happened.
// Never sent back to the agent, like its actions. A reasoning without any text is not kept: the person could not read it.
import type { ReasoningMessage } from './message.ts';

/** A step of one of the agent's reasoning messages, as the agent streams it; text without its message goes on the last. */
export type ReasoningStep = { kind: 'text'; messageId: string | undefined; delta: string } | { kind: 'end'; messageId: string };

/**
 * The reasoning of one run, by the agent's message; `runId`: the run, as the agent started it; `last`: the message a
 * chunk without its message goes on.
 */
export type RunReasoning = { runId: string; messages: Map<string, ReasoningMessage>; last?: string };

export const newRunReasoning = (): RunReasoning => ({ runId: '', messages: new Map() });

/**
 * Derived from the agent's message, so that the web app following the run, which derives it the same way, finds it
 * again; set apart from the text of a message under the same identifier. The run is part of it, since an agent may
 * number its reasoning afresh on every run: a later reasoning never replaces an earlier one.
 */
export const reasoningId = (runId: string, messageId: string): string => `${messageId}~${runId}~reasoning`;

/** Follows the step into the run's reasoning; returns the message it changed, and whether it just appeared. */
export function followReasoning(run: RunReasoning, step: ReasoningStep): { changed: ReasoningMessage; started: boolean } | undefined {
    const messageId = step.messageId ?? run.last;
    if (messageId === undefined) return undefined;
    const current = run.messages.get(messageId);
    if (step.kind === 'end') {
        if (!current || current.reasoning.ended) return undefined;
        return { changed: keep(run, messageId, { ...current, reasoning: { ...current.reasoning, ended: true } }), started: false };
    }
    run.last = messageId;
    if (!current && !step.delta) return undefined;
    const started: ReasoningMessage = current ?? { id: reasoningId(run.runId, messageId), role: 'assistant', text: '', reasoning: { text: '' } };
    const changed = { ...started, reasoning: { text: started.reasoning.text + step.delta } };
    return { changed: keep(run, messageId, changed), started: !current };
}

/**
 * The agent writes, acts or its reply ended: it no longer thinks, even without saying so, as a reasoning streamed in
 * chunks never does. Returns the reasoning it ends.
 */
export function endReasoning(run: RunReasoning): ReasoningMessage[] {
    return [...run.messages]
        .filter(([, m]) => !m.reasoning.ended)
        .map(([messageId, m]) => keep(run, messageId, { ...m, reasoning: { ...m.reasoning, ended: true } }));
}

function keep(run: RunReasoning, messageId: string, message: ReasoningMessage): ReasoningMessage {
    run.messages.set(messageId, message);
    return message;
}
