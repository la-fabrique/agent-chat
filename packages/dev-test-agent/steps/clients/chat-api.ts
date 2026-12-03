// The chat's API as its web app uses it, for one signed-in person: agents offered, a message and the stream of its
// reply (AG-UI over SSE), the reply in progress, conversations and their messages.
import { randomUUID } from 'node:crypto';

export type AgentChoice = { agent: string; name: string; description: string };
export type ConversationSummary = { id: string; agent: string; title: string; archived: boolean };
export type StoredMessage = { id: string; role: 'user' | 'assistant'; text: string };
export type UserMessage = { id: string; text: string };
export type ReplyEvent = { type: string; delta?: string; code?: string; name?: string; value?: { conversationId?: string } };

/** A refusal of the chat, by its stable code. */
export class ChatRefusal extends Error {
    readonly code: string;

    constructor(code: string, message: string) {
        super(`${code}: ${message}`);
        this.code = code;
    }
}

export class ChatApi {
    private readonly url: string;
    private readonly token: string;

    constructor(url: string, token: string) {
        this.url = url;
        this.token = token;
    }

    agents(): Promise<AgentChoice[]> {
        return this.json('GET', '/api/agents');
    }

    /** Sends the message and returns the stream of the reply; the signal closes the connection, as a browser leaving. */
    async write(agent: string, conversationId: string, message: UserMessage, signal?: AbortSignal): Promise<AsyncGenerator<ReplyEvent>> {
        const input = {
            threadId: conversationId,
            runId: randomUUID(),
            messages: [{ id: message.id, role: 'user', content: message.text }],
            state: {},
            tools: [],
            context: [],
            forwardedProps: {}
        };
        const response = await this.send('POST', `/api/agents/${agent}/ag-ui`, input, signal);
        return eventsOf(response);
    }

    /** The reply in progress from its start; undefined when the conversation has none. */
    async follow(conversationId: string): Promise<AsyncGenerator<ReplyEvent> | undefined> {
        const response = await this.send('GET', `/api/conversations/${conversationId}/reply`);
        return response.status === 204 ? undefined : eventsOf(response);
    }

    async stop(conversationId: string): Promise<void> {
        await this.send('POST', `/api/conversations/${conversationId}/stop`);
    }

    async messages(conversationId: string): Promise<StoredMessage[]> {
        return (await this.json<{ messages: StoredMessage[] }>('GET', `/api/conversations/${conversationId}/messages`)).messages;
    }

    async conversations(archived = false): Promise<ConversationSummary[]> {
        return (await this.json<{ conversations: ConversationSummary[] }>('GET', `/api/conversations?archived=${archived}`)).conversations;
    }

    rename(conversationId: string, title: string): Promise<ConversationSummary> {
        return this.json('POST', `/api/conversations/${conversationId}/rename`, { title });
    }

    archive(conversationId: string): Promise<ConversationSummary> {
        return this.json('POST', `/api/conversations/${conversationId}/archive`);
    }

    private async json<T>(method: string, path: string, body?: unknown): Promise<T> {
        return (await (await this.send(method, path, body)).json()) as T;
    }

    private async send(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
        const response = await fetch(`${this.url}${path}`, {
            method,
            headers: { authorization: `Bearer ${this.token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal
        });
        if (response.ok) return response;
        const problem = (await response.json().catch(() => ({}))) as { code?: string; title?: string };
        throw new ChatRefusal(problem.code ?? String(response.status), problem.title ?? '');
    }
}

async function* eventsOf(response: Response): AsyncGenerator<ReplyEvent> {
    if (!response.body) return;
    const decoder = new TextDecoder();
    let buffer = '';
    for await (const chunk of response.body) {
        buffer += decoder.decode(chunk, { stream: true });
        for (let end = buffer.indexOf('\n\n'); end >= 0; end = buffer.indexOf('\n\n')) {
            const data = buffer
                .slice(0, end)
                .split('\n')
                .filter(line => line.startsWith('data:'))
                .map(line => line.slice(5).trim())
                .join('\n');
            buffer = buffer.slice(end + 2);
            if (data) yield JSON.parse(data) as ReplyEvent;
        }
    }
}
