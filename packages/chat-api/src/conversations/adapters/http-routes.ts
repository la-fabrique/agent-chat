// Contract between the chat's web app and its API: agents offered, adding one to a conversation, a message and the
// stream of each agent's reply (AG-UI over SSE, one run per agent named), a message that names no agent, following again
// an agent's reply in progress, stopping it, the list of conversations (active or archived, searched, by pages), a
// conversation, its messages and their files, renaming and archiving. The web app names an agent by its catalog identifier.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { parseRunInput } from '../../ag-ui-client/index.ts';
import { ChatError, isChatErrorCode, titleOf } from '../../shared/errors.ts';
import { type Language, languageOf } from '../../shared/language.ts';
import type { AgentRuns } from '../application/agent-runs.ts';
import type { Conversations } from '../application/conversations.ts';
import { type Conversation, shownTitle } from '../domain/conversation.ts';

type CallerLike = { person: { username: string; name: string }; token: string };

export type ConversationRoutesOptions<S extends CallerLike> = {
    /** Person of the request; ChatError not_signed_in without a valid token. */
    authenticate: (req: FastifyRequest) => Promise<S>;
    /** The chat relays the agent's AG-UI stream: an AG-UI client in the web app reads it unchanged. */
    runs: AgentRuns<S>;
};

const summary = (c: Conversation) => ({
    id: c.id,
    agents: c.agents.map(({ agent, name }) => ({ agent, name })),
    title: shownTitle(c),
    updatedAt: c.updatedAt.toISOString(),
    archived: c.archived
});

export function registerConversationRoutes<S extends CallerLike>(
    app: FastifyInstance,
    conversations: Conversations<S>,
    options: ConversationRoutesOptions<S>
): void {
    const { authenticate } = options;

    app.get('/api/agents', async req => {
        return conversations.agents(await authenticate(req));
    });

    app.post<{ Params: { agent: string } }>('/api/agents/:agent/ag-ui', async (req, reply) => {
        const caller = await authenticate(req);
        const input = parseRunInput(req.body);
        const language = languageOf(req.headers['accept-language']);
        return streamEvents(req, reply, await options.runs.run(caller, { agent: req.params.agent, input, language }));
    });

    app.post<{ Params: { id: string } }>('/api/conversations/:id/ag-ui', async (req, reply) => {
        const caller = await authenticate(req);
        const input = parseRunInput(req.body);
        if (input.threadId !== req.params.id) throw new ChatError('invalid_run');
        return streamEvents(req, reply, await options.runs.note(caller, input));
    });

    app.post<{ Params: { id: string }; Body: { agent?: unknown } }>('/api/conversations/:id/agents', async req =>
        summary(await conversations.addAgent(await authenticate(req), req.params.id, String(req.body?.agent ?? '')))
    );

    app.get<{ Params: RunSlotParams }>('/api/conversations/:id/agents/:agent/reply', async (req, reply) => {
        const events = await options.runs.follow(await authenticate(req), slotOf(req.params));
        if (!events) return reply.status(204).send();
        return streamEvents(req, reply, events);
    });

    app.post<{ Params: RunSlotParams }>('/api/conversations/:id/agents/:agent/stop', async (req, reply) => {
        await options.runs.stop(await authenticate(req), slotOf(req.params));
        return reply.status(204).send();
    });

    app.get<{ Params: { id: string } }>('/api/conversations/:id', async req => summary(await conversations.find(await authenticate(req), req.params.id)));

    app.get<{ Params: { id: string } }>('/api/conversations/:id/messages', async req => ({
        messages: await conversations.history(await authenticate(req), req.params.id)
    }));

    app.get<{ Params: { id: string; fileId: string } }>('/api/conversations/:id/files/:fileId', async (req, reply) => {
        const file = await conversations.file(await authenticate(req), req.params.id, req.params.fileId);
        // Opened as a download, never shown by the browser as a page of the chat.
        return reply
            .type(file.mimeType)
            .header('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`)
            .header('x-content-type-options', 'nosniff')
            .send(file.data);
    });

    app.get<{ Querystring: Partial<Record<'archived' | 'search' | 'pageSize' | 'pageToken', string | string[]>> }>('/api/conversations', async req => {
        const [archived, search, pageSize, pageToken] = [req.query.archived, req.query.search, req.query.pageSize, req.query.pageToken].map(singleValue);
        const page = await conversations.list(await authenticate(req), { archived: archived === 'true', search, pageSize, pageToken });
        return { conversations: page.conversations.map(summary), ...(page.nextPageToken ? { nextPageToken: page.nextPageToken } : {}) };
    });

    app.post<{ Params: { id: string } }>('/api/conversations/:id/archive', async req =>
        summary(await conversations.archive(await authenticate(req), req.params.id))
    );

    app.post<{ Params: { id: string }; Body: { title?: string } }>('/api/conversations/:id/rename', async req =>
        summary(await conversations.rename(await authenticate(req), req.params.id, String(req.body?.title ?? '')))
    );

    app.post<{ Params: { id: string } }>('/api/conversations/:id/unarchive', async req =>
        summary(await conversations.unarchive(await authenticate(req), req.params.id))
    );
}

type RunSlotParams = { id: string; agent: string };

const slotOf = ({ id, agent }: RunSlotParams) => ({ conversationId: id, agent });

/** A parameter given twice in the query string reaches the route as an array: the list refuses it. */
function singleValue(value: unknown): string | undefined {
    if (value === undefined || typeof value === 'string') return value;
    throw new ChatError('invalid_page');
}

/** SSE stream: one JSON event per message. A browser that leaves stops following; the run goes on without it. */
async function streamEvents(req: FastifyRequest, reply: FastifyReply, events: AsyncGenerator<unknown>): Promise<void> {
    const language = languageOf(req.headers['accept-language']);
    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', 'x-accel-buffering': 'no', 'content-language': language });
    try {
        for await (const event of events) {
            if (raw.destroyed) break;
            raw.write(`data: ${JSON.stringify(inLanguage(event, language))}\n\n`);
        }
    } finally {
        raw.end();
    }
}

/**
 * A run is shared by every browser that follows it, each in its own language: the chat's own failures are put in the
 * follower's words here. An error the agent raised itself is relayed as the agent wrote it.
 */
function inLanguage(event: unknown, language: Language): unknown {
    if (typeof event !== 'object' || event === null || !('type' in event) || event.type !== 'RUN_ERROR') return event;
    const code = 'code' in event ? event.code : undefined;
    return isChatErrorCode(code) ? { ...event, message: titleOf(code, language) } : event;
}
