// The chat's API as its web app uses it, for one signed-in person: agents offered, a message and the stream of its
// reply (AG-UI over SSE), the answer to an agent's question, the reply in progress, conversations and their messages.
import { randomUUID } from 'node:crypto';

export type AgentChoice = { agent: string; name: string; description: string; speaksFirst: boolean };
export type ConversationSummary = { id: string; agent: string; title: string; archived: boolean };
/** A question of the agent: its text is the message's; the answer, once Marie gave it. */
export type StoredQuestion = { choices: string[]; answer?: string };
/** An action the agent ran itself: what it sent the tool, what it got back once it came, and whether the reply failed first. */
export type StoredAction = { toolCallId: string; tool: string; input: string; result?: string; failed?: true; finished?: true };
/** What the agent thought, as the chat keeps it; `ended` once it stopped thinking or its reply ended. */
export type StoredReasoning = { text: string; ended?: true };
/** A file attached to a message, as the chat keeps it. */
export type StoredFile = { id: string; name: string; mimeType: string; size: number };
export type StoredMessage = {
    id: string;
    role: 'user' | 'assistant';
    text: string;
    files?: StoredFile[];
    question?: StoredQuestion;
    action?: StoredAction;
    reasoning?: StoredReasoning;
};
/** A file as the web app sends it. */
export type SentFile = { name: string; mimeType: string; data: Buffer };
export type UserMessage = { id: string; text: string; files?: SentFile[] };
/** A link to another app of the company, as the web app shows it. */
export type AppLink = { label: { key: string; fallback?: string }; url: string; icon?: string; newTab?: boolean };
/** What the person chose for the chat, kept with their account. */
export type Preferences = { sendWhenDictationStops: boolean };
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
    /** The language the person's browser prefers; without it, the browser states none. */
    language: string | undefined;

    constructor(url: string, token: string) {
        this.url = url;
        this.token = token;
    }

    agents(): Promise<AgentChoice[]> {
        return this.json('GET', '/api/agents');
    }

    /** Sends the message and returns the stream of the reply; the signal closes the connection, as a browser leaving. */
    write(agent: string, conversationId: string, message: UserMessage, signal?: AbortSignal): Promise<AsyncGenerator<ReplyEvent>> {
        return this.run(agent, conversationId, { id: message.id, role: 'user', content: contentOf(message) }, signal);
    }

    /** Opens a new conversation without any message, for the agent to speak first; returns the stream of its greeting. */
    open(agent: string, conversationId: string): Promise<AsyncGenerator<ReplyEvent>> {
        return this.run(agent, conversationId);
    }

    /** Answers the agent's question, named by the chat's id, with no new message; returns the stream of the reply. */
    answer(agent: string, conversationId: string, questionId: string, choice: string): Promise<AsyncGenerator<ReplyEvent>> {
        return this.run(agent, conversationId, { id: randomUUID(), role: 'tool', toolCallId: questionId, content: choice });
    }

    private async run(agent: string, conversationId: string, message?: object, signal?: AbortSignal): Promise<AsyncGenerator<ReplyEvent>> {
        const messages = message ? [message] : [];
        const input = { threadId: conversationId, runId: randomUUID(), messages, state: {}, tools: [], context: [], forwardedProps: {} };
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

    /** A file of the conversation, its bytes as the chat serves them. */
    async file(conversationId: string, fileId: string): Promise<Buffer> {
        const response = await this.send('GET', `/api/conversations/${conversationId}/files/${fileId}`);
        return Buffer.from(await response.arrayBuffer());
    }

    async conversations(archived = false): Promise<ConversationSummary[]> {
        return (await this.json<{ conversations: ConversationSummary[] }>('GET', `/api/conversations?archived=${archived}`)).conversations;
    }

    /** First page of the person's conversations that mention the text. */
    async search(text: string): Promise<ConversationSummary[]> {
        return (await this.json<{ conversations: ConversationSummary[] }>('GET', `/api/conversations?search=${encodeURIComponent(text)}`)).conversations;
    }

    rename(conversationId: string, title: string): Promise<ConversationSummary> {
        return this.json('POST', `/api/conversations/${conversationId}/rename`, { title });
    }

    archive(conversationId: string): Promise<ConversationSummary> {
        return this.json('POST', `/api/conversations/${conversationId}/archive`);
    }

    /** Links to the company's other apps meant for the person. */
    appLinks(): Promise<AppLink[]> {
        return this.json('GET', '/api/me/app-links');
    }

    preferences(): Promise<Preferences> {
        return this.json('GET', '/api/me/preferences');
    }

    choose(preferences: Preferences): Promise<Preferences> {
        return this.json('PUT', '/api/me/preferences', preferences);
    }

    private async json<T>(method: string, path: string, body?: unknown): Promise<T> {
        return (await (await this.send(method, path, body)).json()) as T;
    }

    private async send(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
        const response = await fetch(`${this.url}${path}`, {
            method,
            headers: {
                authorization: `Bearer ${this.token}`,
                ...(this.language ? { 'accept-language': this.language } : {}),
                ...(body === undefined ? {} : { 'content-type': 'application/json' })
            },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal
        });
        if (response.ok) return response;
        const problem = (await response.json().catch(() => ({}))) as { code?: string; title?: string };
        throw new ChatRefusal(problem.code ?? String(response.status), problem.title ?? '');
    }
}

/** A message with files goes as AG-UI media parts, the bytes inline and the file's name in the part's metadata. */
function contentOf({ text, files }: UserMessage): unknown {
    if (!files?.length) return text;
    const parts = files.map(({ name, mimeType, data }) => ({
        type: mimeType.startsWith('image/') ? 'image' : 'document',
        source: { type: 'data', value: data.toString('base64'), mimeType },
        metadata: { name }
    }));
    return [...(text ? [{ type: 'text', text }] : []), ...parts];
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
