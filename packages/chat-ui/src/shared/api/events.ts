// Stream of an agent's reply, read by the AG-UI client: the run started by a message or by the answer to the agent's
// question, or the reply in progress followed again after a cut, from its start, without sending the message to the agent again. Requests go through the
// API client, for the person's token and the API's reasons of refusal.
import { HttpAgent, type RunAgentInput } from '@ag-ui/client';
import { ApiError, call, errorOf } from './client.ts';
import type { RunEvent } from './types.ts';

/** End of a stream: closed by the API, cut on the way (connection lost), or no reply in progress to follow. */
export type StreamEnd = 'closed' | 'cut' | 'none';

export type StreamOptions = { onEvent: (event: RunEvent) => void; signal: AbortSignal };

/** The API answers 204 when the conversation has no reply in progress: there is no stream to read. */
class NoReplyInProgress extends Error {}

/** The reply in progress is read again by a GET, the run input staying with the chat. */
class ReplyFollower extends HttpAgent {
    protected override requestInit(): RequestInit {
        return { method: 'GET', headers: { ...this.headers, Accept: 'text/event-stream' } };
    }
}

/** The message as a run of the agent: the conversation is the thread, the person's message its only message. */
export function runAgent(agent: string, conversationId: string, message: { id: string; text: string }, options: StreamOptions): Promise<StreamEnd> {
    const url = `/api/agents/${encodeURIComponent(agent)}/ag-ui`;
    const input = runInput(conversationId, [{ id: message.id, role: 'user', content: message.text }]);
    return follow(new HttpAgent({ url, fetch: apiFetch(options.signal) }), input, options.onEvent);
}

/** A run without any message opens the conversation: the chat sends the agent the opening message it declares. */
export function openConversation(agent: string, conversationId: string, options: StreamOptions): Promise<StreamEnd> {
    const url = `/api/agents/${encodeURIComponent(agent)}/ag-ui`;
    return follow(new HttpAgent({ url, fetch: apiFetch(options.signal) }), runInput(conversationId, []), options.onEvent);
}

/** The answer as a run of the agent: a tool result naming the question by the chat's id, and no new message. */
export function answerQuestion(
    agent: string,
    conversationId: string,
    answer: { questionId: string; choice: string },
    options: StreamOptions
): Promise<StreamEnd> {
    const url = `/api/agents/${encodeURIComponent(agent)}/ag-ui`;
    const result = { id: crypto.randomUUID(), role: 'tool' as const, toolCallId: answer.questionId, content: answer.choice };
    return follow(new HttpAgent({ url, fetch: apiFetch(options.signal) }), runInput(conversationId, [result]), options.onEvent);
}

export function followReply(conversationId: string, options: StreamOptions): Promise<StreamEnd> {
    const url = `/api/conversations/${encodeURIComponent(conversationId)}/reply`;
    return follow(new ReplyFollower({ url, fetch: apiFetch(options.signal) }), runInput(conversationId, []), options.onEvent);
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
function apiFetch(signal: AbortSignal) {
    return async (url: string, init: RequestInit): Promise<Response> => {
        const res = await call(url, { ...init, signal });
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
