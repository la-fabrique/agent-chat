// The actions the agent runs itself during a reply, kept to show the person what the agent did for them, at the place
// it happened. They are never sent back to the agent: an action stopped or failed has no result, and the chat would
// have to invent one.
import type { ActionMessage } from './message.ts';

/** A step of one of the agent's calls, as the agent streams it. */
export type ActionStep =
    | { kind: 'start'; toolCallId: string; tool: string }
    | { kind: 'input'; toolCallId: string; delta: string }
    | { kind: 'end'; toolCallId: string }
    | { kind: 'result'; toolCallId: string; result: string };

/** The actions of one run, by the agent's call: its call ids are only unique within the run. */
export type RunActions = Map<string, ActionMessage>;

/** Follows the step into the run's actions; returns the action it changed, under an identifier of the chat. */
export function followAction(actions: RunActions, step: ActionStep, newId: () => string): ActionMessage | undefined {
    if (step.kind === 'start') {
        const started: ActionMessage = { id: newId(), role: 'assistant', text: '', action: { toolCallId: step.toolCallId, tool: step.tool, input: '' } };
        actions.set(step.toolCallId, started);
        return started;
    }
    const current = actions.get(step.toolCallId);
    if (!current) return undefined;
    if (step.kind === 'end') return current;
    const action = step.kind === 'input' ? { ...current.action, input: current.action.input + step.delta } : { ...current.action, result: step.result };
    const changed = { ...current, action };
    actions.set(step.toolCallId, changed);
    return changed;
}

/** The reply failed: the actions still without a result did not work. */
export function failUnfinished(actions: RunActions): ActionMessage[] {
    return withoutResult(actions).map(m => ({ ...m, action: { ...m.action, failed: true } }));
}

/** The reply finished: an action without a result is done all the same, since an agent need not stream one. */
export function finishUnfinished(actions: RunActions): ActionMessage[] {
    return withoutResult(actions).map(m => ({ ...m, action: { ...m.action, finished: true } }));
}

const withoutResult = (actions: RunActions): ActionMessage[] => [...actions.values()].filter(m => m.action.result === undefined);
