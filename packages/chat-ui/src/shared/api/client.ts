// Client of the chat API, called on relative paths (Vite proxy in development, nginx in the image), with the person's
// token; only the API reaches the agents.
import i18n from 'i18next';
import { currentUser, login } from '../model/auth.ts';
import type { AgentChoice, AppLink, ConversationPage, ConversationSummary, Me, PageRequest, Preferences, StoredMessage } from './types.ts';

export class ApiError extends Error {
    readonly status: number;
    readonly code: string;
    constructor(status: number, code: string, message: string) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

/** Error of a non-2xx response, a problem detail: its title, written in the language the call asked for, is shown as is. */
export async function errorOf(res: Response): Promise<ApiError> {
    const text = await res.text();
    try {
        const problem = JSON.parse(text) as { code?: string; title?: string };
        return new ApiError(res.status, problem.code ?? 'error', problem.title ?? `HTTP ${res.status}`);
    } catch {
        // Non-JSON response: the API is missing behind the proxy (502/504) or the route is unknown.
        return new ApiError(res.status, 'api_unavailable', res.status >= 500 ? i18n.t('session.apiUnreachable') : `HTTP ${res.status}`);
    }
}

/** Call of the API with the person's token; without a session, goes to sign in. A network failure becomes an ApiError. */
export async function call(path: string, init: RequestInit = {}): Promise<Response> {
    const user = await currentUser();
    if (!user) {
        await login();
        throw new ApiError(401, 'not_signed_in', i18n.t('session.expired'));
    }
    const headers = new Headers(init.headers);
    headers.set('authorization', `Bearer ${user.access_token}`);
    // The chat's language, not the browser's list: they differ when the browser prefers a language the chat lacks.
    if (i18n.resolvedLanguage) headers.set('accept-language', i18n.resolvedLanguage);
    try {
        const res = await fetch(path, { ...init, headers });
        if (res.status === 401) await login();
        return res;
    } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') throw e;
        throw new ApiError(0, 'api_unavailable', i18n.t('session.apiUnreachable'));
    }
}

export const jsonBody = (body: unknown): RequestInit => ({
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
});

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await call(path, init);
    if (!res.ok) throw await errorOf(res);
    return (await res.json()) as T;
}

const id = encodeURIComponent;

function pageQuery({ archived, search, pageSize, pageToken }: PageRequest): string {
    const query = new URLSearchParams();
    if (archived) query.set('archived', 'true');
    if (search) query.set('search', search);
    if (pageSize) query.set('pageSize', String(pageSize));
    if (pageToken) query.set('pageToken', pageToken);
    return query.size ? `?${query}` : '';
}

export const api = {
    me: () => request<Me>('/api/me'),
    appLinks: () => request<AppLink[]>('/api/me/app-links'),
    preferences: () => request<Preferences>('/api/me/preferences'),
    choosePreferences: (preferences: Preferences) => request<Preferences>('/api/me/preferences', { ...jsonBody(preferences), method: 'PUT' }),
    agents: () => request<AgentChoice[]>('/api/agents'),
    conversations: (page: PageRequest = {}) => request<ConversationPage>(`/api/conversations${pageQuery(page)}`),
    archive: (conversationId: string) => request<ConversationSummary>(`/api/conversations/${id(conversationId)}/archive`, jsonBody({})),
    unarchive: (conversationId: string) => request<ConversationSummary>(`/api/conversations/${id(conversationId)}/unarchive`, jsonBody({})),
    rename: (conversationId: string, title: string) => request<ConversationSummary>(`/api/conversations/${id(conversationId)}/rename`, jsonBody({ title })),
    addAgent: (conversationId: string, agent: string) => request<ConversationSummary>(`/api/conversations/${id(conversationId)}/agents`, jsonBody({ agent })),
    conversation: (conversationId: string) => request<ConversationSummary>(`/api/conversations/${id(conversationId)}`),
    messages: async (conversationId: string) => (await request<{ messages: StoredMessage[] }>(`/api/conversations/${id(conversationId)}/messages`)).messages,
    /** A file Marie attached, with its bytes. */
    file: async (conversationId: string, fileId: string) => {
        const res = await call(`/api/conversations/${id(conversationId)}/files/${id(fileId)}`);
        if (!res.ok) throw await errorOf(res);
        return res.blob();
    },
    /** Resolves once the agent's reply is stopped and what the agent wrote is saved. */
    stop: async (conversationId: string, agent: string) => {
        const res = await call(`/api/conversations/${id(conversationId)}/agents/${id(agent)}/stop`, { method: 'POST' });
        if (!res.ok) throw await errorOf(res);
    }
};
