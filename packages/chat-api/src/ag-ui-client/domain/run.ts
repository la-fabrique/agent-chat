// An AG-UI run as the chat relays it: input and events stay those of the protocol, so that the web app can consume
// them with any AG-UI client. From the web app the chat only reads the thread and the person's last message or
// answer; the messages sent to the agent are the ones the chat keeps.
import { type SentFile, sentFilesOf } from './files.ts';

export type ToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };

/** `name`: the author's display name, which tells apart the participants of one role. */
export type RunMessage = { id: string; role: string; name?: string; content?: unknown; toolCalls?: ToolCall[]; toolCallId?: string };

export type RunInput = { threadId: string; runId: string; messages: RunMessage[]; [field: string]: unknown };

export type RunEvent = { type: string; [field: string]: unknown };

/** The person's last message says nothing: no text, no file, or no message at all. */
export function lastUserMessageIsEmpty(input: RunInput): boolean {
    const last = lastUserMessage(input);
    return !last || (!last.text.trim() && !last.files?.length);
}

/** A run without any message: the web app opens the conversation and the agent speaks first. */
export const isOpening = (input: RunInput): boolean => input.messages.length === 0;

/** The person's last message, as the web app sends it; `files` undefined when one of them is not carried inline. */
export function lastUserMessage(input: RunInput): { id: string; text: string; files: SentFile[] | undefined } | undefined {
    const last = input.messages.findLast(m => m.role === 'user');
    return last && { id: last.id, text: textOf(last.content), files: sentFilesOf(last.content) };
}

/** Text of a message or a tool result: plain, or the text of its parts. */
export function textOf(content: unknown): string {
    if (typeof content === 'string') return content;
    if (!Array.isArray(content)) return '';
    return content.map(part => (isTextPart(part) ? part.text : '')).join('');
}

const isTextPart = (part: unknown): part is { type: 'text'; text: string } =>
    typeof part === 'object' && part !== null && 'type' in part && part.type === 'text' && 'text' in part && typeof part.text === 'string';

/**
 * The agent sees its own thread, never the identifier chosen by the web app: a person who sends someone else's
 * identifier cannot reach that person's thread at the agent.
 */
export const toThread = (input: RunInput, threadId: string, messages: RunMessage[]): RunInput => ({ ...input, threadId, messages });

/** Event as the web app expects it: under the thread it asked for. */
export const fromThread = (event: RunEvent, threadId: string): RunEvent => ('threadId' in event ? { ...event, threadId } : event);

export const isRunStarted = (event: RunEvent): boolean => event.type === 'RUN_STARTED';

/** The run the agent started; undefined for any other event, or a start that does not name its run. */
export const startedRun = (event: RunEvent): string | undefined => (isRunStarted(event) && typeof event.runId === 'string' ? event.runId : undefined);

export const isRunFinished = (event: RunEvent): boolean => event.type === 'RUN_FINISHED';

/** Information of the chat itself, carried as an AG-UI custom event so that the stream stays pure AG-UI. */
export const customEvent = (name: string, value: unknown): RunEvent => ({ type: 'CUSTOM', name, value });

export const runError = (code: string, message: string): RunEvent => ({ type: 'RUN_ERROR', code, message });

/** A piece of the agent's reply text, as it streams it. */
export function textDelta(event: RunEvent): { messageId: string; delta: string } | undefined {
    if (event.type !== 'TEXT_MESSAGE_CONTENT' && event.type !== 'TEXT_MESSAGE_CHUNK') return undefined;
    const { messageId, delta } = event;
    return typeof messageId === 'string' && typeof delta === 'string' ? { messageId, delta } : undefined;
}

export const isTextMessageStart = (event: RunEvent): boolean => event.type === 'TEXT_MESSAGE_START';

export const isTextMessageEnd = (event: RunEvent): boolean => event.type === 'TEXT_MESSAGE_END';
