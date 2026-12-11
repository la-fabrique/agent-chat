// Paging of the conversation list (pageSize, pageToken, nextPageToken): the token is a cursor on the last conversation
// returned, not an offset, so a conversation that moves to the top while the list is scrolled leaves neither a
// duplicate nor a gap among the next ones.
import { Buffer } from 'node:buffer';
import { ChatError } from '../../shared/errors.ts';
import type { Conversation } from './conversation.ts';

export const DEFAULT_PAGE_SIZE = 30;
export const MAX_PAGE_SIZE = 100;
/** Longer than any word or phrase a person looks for; the search also travels in every page token. */
export const MAX_SEARCH_LENGTH = 200;

/** Place of a conversation in the list: the date of its last message, then its identifier. */
export type ListPosition = { updatedAt: Date; id: string };

/** Requested page: the person's conversations, active or archived, that mention the search if any, after a position. */
export type ListQuery = { owner: string; archived: boolean; search?: string; size: number; after?: ListPosition };

export type ListRequest = { archived: boolean; search?: string; pageSize?: string; pageToken?: string };

export type ConversationPage = { conversations: Conversation[]; nextPageToken?: string };

/** Content of the token: valid only for the person, the list (active or archived) and the search that received it. */
type Token = { owner: string; archived: boolean; search?: string; updatedAt: string; id: string };

/**
 * Page requested by the person; an unreadable size or token, or a search too long, is refused. A search looks
 * through the active conversations only: an archived one comes back to the list before it can be found, so a search
 * of the archived list is refused rather than answered with active conversations.
 */
export function listQueryOf(owner: string, request: ListRequest): ListQuery {
    const size = pageSizeOf(request.pageSize);
    const search = request.search?.trim();
    if (search && (request.archived || search.length > MAX_SEARCH_LENGTH)) throw new ChatError('invalid_page');
    const query = search ? { owner, archived: false, search, size } : { owner, archived: request.archived, size };
    return request.pageToken ? { ...query, after: positionOf(request.pageToken, query) } : query;
}

/** Page returned from at most `size + 1` conversations read in order: the last one only tells whether more follow. */
export function pageOf(read: Conversation[], query: ListQuery): ConversationPage {
    const conversations = read.slice(0, query.size);
    const last = conversations.at(-1);
    if (read.length <= query.size || !last) return { conversations };
    return { conversations, nextPageToken: tokenOf(query, last) };
}

/** Order of the list: the most recently continued first; on equal dates, the identifier decides. */
export function newestFirst(a: ListPosition, b: ListPosition): number {
    return b.updatedAt.getTime() - a.updatedAt.getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
}

/** The conversation comes after the position in the list. */
export const comesAfter = (conversation: ListPosition, position: ListPosition): boolean => newestFirst(position, conversation) < 0;

function pageSizeOf(requested: string | undefined): number {
    if (requested === undefined || requested === '') return DEFAULT_PAGE_SIZE;
    const size = Number(requested);
    if (!Number.isInteger(size) || size < 1 || size > MAX_PAGE_SIZE) throw new ChatError('invalid_page');
    return size;
}

function tokenOf(query: ListQuery, last: Conversation): string {
    const token: Token = { owner: query.owner, archived: query.archived, search: query.search, updatedAt: last.updatedAt.toISOString(), id: last.id };
    return Buffer.from(JSON.stringify(token)).toString('base64url');
}

function positionOf(pageToken: string, query: Pick<ListQuery, 'owner' | 'archived' | 'search'>): ListPosition {
    const token = readToken(pageToken);
    const updatedAt = new Date(token?.updatedAt ?? Number.NaN);
    const id = token?.id;
    if (
        !token ||
        token.owner !== query.owner ||
        token.archived !== query.archived ||
        token.search !== query.search ||
        Number.isNaN(updatedAt.getTime()) ||
        typeof id !== 'string' ||
        !id
    )
        throw new ChatError('invalid_page');
    return { updatedAt, id };
}

function readToken(pageToken: string): Partial<Token> | undefined {
    try {
        const token: unknown = JSON.parse(Buffer.from(pageToken, 'base64url').toString('utf8'));
        return typeof token === 'object' && token !== null ? (token as Partial<Token>) : undefined;
    } catch {
        return undefined;
    }
}
