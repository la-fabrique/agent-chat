// Stream of an agent's reply, read by the AG-UI client: the run started by a message or by the answer to the agent's
// question, or the agent's reply in progress followed again after a cut, from its start, without sending the message
// to the agent again. A message reaches each agent it names in a run of its own; a message that names none goes in a
// run of the conversation, which reaches no agent. Requests go through the API client, for the person's token and the
// API's reasons of refusal.
import { type ContentPart, HttpAgent, type RunAgentInput } from '@ag-ui/client';
import { ApiError, call, errorOf } from './client.ts';
import type { OutgoingFile, RunEvent } from './types.ts';

/** End of a stream: closed by the API, cut on the way (connection lost), or no reply in progress to follow. */
export type StreamEnd = 'closed' | 'cut' | 'none';

/** `onOpen`: the API answered the request, or refused it: the next run of the same message may leave. */
export type StreamOptions = { onEvent: (event: RunEvent) => void; signal: AbortSignal; onOpen?: () => void };

/** The API answers 204 when the conversation has no reply in progress: there is no stream to read. */
class NoReplyInProgress extends Error {}

/** The reply in progress is read again by a GET, the run input staying with the chat. */
class ReplyFollower extends HttpAgent {
    protected override requestInit(): RequestInit {
        return { method: 'GET', headers: { ...this.headers, Accept: 'text/event-stream' } };
    }
}

/** The message as a run of the agent: the conversation is the thread, the person's message its only message. */
export function runAgent(agent: string, conversationId: string, message: SentMessage, options: StreamOptions): Promise<StreamEnd> {
    return agentRun(agent, runInput(conversationId, [userMessage(message)]), options);
}

/** The message as a run of the conversation, which keeps it without reaching any agent. */
export function writeToNoAgent(conversationId: string, message: SentMessage, options: StreamOptions): Promise<StreamEnd> {
    const url = `/api/conversations/${encodeURIComponent(conversationId)}/ag-ui`;
    return follow(new HttpAgent({ url, fetch: apiFetch(options) }), runInput(conversationId, [userMessage(message)]), options.onEvent);
}

type SentMessage = { id: string; text: string; files?: OutgoingFile[] };

const userMessage = (message: SentMessage) => ({ id: message.id, role: 'user' as const, content: contentOf(message.text, message.files ?? []) });

/**
 * Files go as AG-UI media parts with their bytes inline; the file's name, which no standard field of the part holds,
 * goes in its metadata.
 */
function contentOf(text: string, files: OutgoingFile[]): string | ContentPart[] {
    if (!files.length) return text;
    const parts = files.map(
        ({ name, mimeType, base64 }): ContentPart => ({
            type: mimeType.startsWith('image/') ? 'image' : 'document',
            source: { type: 'data', value: base64, mimeType },
            metadata: { name }
        })
    );
    return [...(text ? [{ type: 'text' as const, text }] : []), ...parts];
}

/** A run without any message opens the conversation: the chat sends the agent the opening message it declares. */
export function openConversation(agent: string, conversationId: string, options: StreamOptions): Promise<StreamEnd> {
    return agentRun(agent, runInput(conversationId, []), options);
}

/** The answer as a run of the agent: a tool result naming the question by the chat's id, and no new message. */
export function answerQuestion(
    agent: string,
    conversationId: string,
    answer: { questionId: string; choice: string },
    options: StreamOptions
): Promise<StreamEnd> {
    const result = { id: crypto.randomUUID(), role: 'tool' as const, toolCallId: answer.questionId, content: answer.choice };
    return agentRun(agent, runInput(conversationId, [result]), options);
}

function agentRun(agent: string, input: RunAgentInput, options: StreamOptions): Promise<StreamEnd> {
    const url = `/api/agents/${encodeURIComponent(agent)}/ag-ui`;
    return follow(new HttpAgent({ url, fetch: apiFetch(options) }), input, options.onEvent);
}

export function followReply(agent: string, conversationId: string, options: StreamOptions): Promise<StreamEnd> {
    const url = `/api/conversations/${encodeURIComponent(conversationId)}/agents/${encodeURIComponent(agent)}/reply`;
    return follow(new ReplyFollower({ url, fetch: apiFetch(options) }), runInput(conversationId, []), options.onEvent);
}

const runInput = (threadId: string, messages: RunAgentInput['messages']): RunAgentInput => ({
    threadId,
    runId: crypto.randomUUID(),
    messages,
    state: {},
    tools: [],
    context: [],
    forwardedProps: {}
});

/** A refusal of the API (non 2xx) is thrown as an ApiError before any event, with the API's reason. */
function apiFetch({ signal, onOpen }: StreamOptions) {
    return async (url: string, init: RequestInit): Promise<Response> => {
        const res = await call(url, { ...init, signal }).finally(onOpen);
        if (!res.ok) throw await errorOf(res);
        if (res.status === 204) throw new NoReplyInProgress();
        return res;
    };
}

function follow(agent: HttpAgent, input: RunAgentInput, onEvent: (event: RunEvent) => void): Promise<StreamEnd> {
    return new Promise((resolve, reject) => {
        agent.run(input).subscribe({
            next: event => onEvent(event as RunEvent),
            complete: () => resolve('closed'),
            error: (e: unknown) => {
                if (e instanceof NoReplyInProgress) resolve('none');
                // Refused by the API, unreachable, or left by the web app; anything else broke the stream on the way.
                else if (e instanceof ApiError || isAbort(e)) reject(e);
                else resolve('cut');
            }
        });
    });
}

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';
