// The tools the agent runs itself, as AG-UI streams them: a call starts with the tool's name, its input comes in
// pieces, then its result. The chat's own tool, `ask_person`, is a question to the person, not an action.
import { ASK_PERSON } from './ask-person.ts';
import { type RunEvent, textOf } from './run.ts';

export type ToolCallEvent =
    | { kind: 'start'; toolCallId: string; tool: string }
    | { kind: 'input'; toolCallId: string; delta: string }
    | { kind: 'end'; toolCallId: string }
    | { kind: 'result'; toolCallId: string; result: string };

/** A step of one of the agent's own tool calls; undefined for any other event, and for a call to `ask_person`. */
export function toolCallEvent(event: RunEvent): ToolCallEvent | undefined {
    const { toolCallId } = event;
    if (typeof toolCallId !== 'string') return undefined;
    if (event.type === 'TOOL_CALL_START' && typeof event.toolCallName === 'string' && event.toolCallName !== ASK_PERSON)
        return { kind: 'start', toolCallId, tool: event.toolCallName };
    if (event.type === 'TOOL_CALL_ARGS' && typeof event.delta === 'string') return { kind: 'input', toolCallId, delta: event.delta };
    if (event.type === 'TOOL_CALL_END') return { kind: 'end', toolCallId };
    if (event.type === 'TOOL_CALL_RESULT') return { kind: 'result', toolCallId, result: textOf(event.content) };
    return undefined;
}

/** The call a TOOL_CALL_START opens, an action as well as a question to the person. */
export const startedCall = (event: RunEvent): string | undefined =>
    event.type === 'TOOL_CALL_START' && typeof event.toolCallId === 'string' ? event.toolCallId : undefined;

export const isRunError = (event: RunEvent): boolean => event.type === 'RUN_ERROR';

/**
 * The error the AG-UI client (@ag-ui/client) ends the stream with once its request is aborted: the protocol gives
 * `code` no vocabulary, so any other error, even one that comes after a stop, is the agent's own.
 */
export const isAbortError = (event: RunEvent): boolean => isRunError(event) && event.code === 'abort';
