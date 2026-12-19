import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { describe, it } from 'node:test';
import type { Conversation } from '../src/conversations/domain/conversation.ts';
import { DEFAULT_PAGE_SIZE, listQueryOf, MAX_PAGE_SIZE, pageOf } from '../src/conversations/domain/conversation-page.ts';

const conversation = (id: string, minute: number): Conversation => ({
    id,
    owner: 'marie',
    agents: [{ agent: 'echo-agent', name: 'Echo agent', contextId: `c-${id}` }],
    title: id,
    createdAt: new Date(0),
    updatedAt: new Date(Date.UTC(2026, 10, 14, 10, minute)),
    archived: false,
    listed: true
});

const encoded = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

describe('pages of the conversation list', () => {
    it('asks for 30 conversations by default, and 100 at most', () => {
        assert.equal(listQueryOf('marie', { archived: false }).size, DEFAULT_PAGE_SIZE);
        assert.equal(listQueryOf('marie', { archived: false, pageSize: String(MAX_PAGE_SIZE) }).size, MAX_PAGE_SIZE);
        for (const pageSize of ['0', '101', '2.5', 'trente'])
            assert.throws(() => listQueryOf('marie', { archived: false, pageSize }), { code: 'invalid_page' }, pageSize);
    });
    it('gives a next-page token only when a conversation remains after the page', () => {
        const query = listQueryOf('marie', { archived: false, pageSize: '2' });
        const read = [conversation('c', 3), conversation('b', 2), conversation('a', 1)];
        const page = pageOf(read, query);
        assert.deepEqual(
            page.conversations.map(c => c.id),
            ['c', 'b']
        );
        assert.deepEqual(listQueryOf('marie', { archived: false, pageSize: '2', pageToken: page.nextPageToken }).after, {
            updatedAt: read[1]?.updatedAt,
            id: 'b'
        });
        assert.equal(pageOf(read.slice(0, 2), query).nextPageToken, undefined);
    });
    it('refuses an unreadable or incomplete token', () => {
        for (const pageToken of ['pas-un-jeton', encoded([]), encoded({ owner: 'marie', archived: false })])
            assert.throws(() => listQueryOf('marie', { archived: false, pageToken }), { code: 'invalid_page' }, pageToken);
    });
});
