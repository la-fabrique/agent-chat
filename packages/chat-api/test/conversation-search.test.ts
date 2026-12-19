import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import { createAgentCatalog } from '../src/agent-catalog/index.ts';
import { createConversations } from '../src/conversations/application/conversations.ts';
import { MAX_SEARCH_LENGTH } from '../src/conversations/domain/conversation-page.ts';
import type { ChatMessage } from '../src/conversations/domain/message.ts';
import { inMemoryConversations, inMemoryMessages } from './in-memory-stores.ts';

const marie = { person: { username: 'marie', name: 'Marie' }, token: 'marie-token' };
const jean = { person: { username: 'jean', name: 'Jean' }, token: 'jean-token' };

describe('searching the conversation list', () => {
    let minute = 0;
    const build = () => {
        const messages = inMemoryMessages();
        const store = inMemoryConversations(messages);
        const catalog = createAgentCatalog({ source: { list: async () => [] }, registryToken: async token => token });
        const conversations = createConversations({ catalog, store, messages, clock: { now: () => new Date() }, ids: { next: randomUUID } });
        /** A conversation of the owner, titled by its first message, with the agent's reply and any later message. */
        const converse = async (owner: string, [first = '', ...later]: string[], reply = 'Yes, all is well.') => {
            const id = randomUUID();
            const at = new Date(Date.UTC(2026, 10, 14, 10, ++minute));
            await store.create({
                id,
                owner,
                agents: [{ agent: 'leave', name: 'Leave', contextId: id }],
                title: first,
                createdAt: at,
                updatedAt: at,
                archived: false,
                listed: true
            });
            for (const text of [first, ...later]) {
                await messages.startTurn(id, { id: randomUUID(), role: 'user', text }, []);
                await messages.saveReply(id, { id: randomUUID(), role: 'assistant', text: reply });
            }
            return id;
        };
        const found = async (caller: typeof marie, search: string, archived = false) =>
            (await conversations.list(caller, { archived, search })).conversations.map(c => c.id);
        return { store, messages, conversations, converse, found };
    };

    it('finds a conversation by a word of its title, upper and lower case aside', async () => {
        const chat = build();
        const payslip = await chat.converse('marie', ['When does my payslip come?']);
        const leave = await chat.converse('marie', ['How many days of leave do I have left?']);
        assert.deepEqual(await chat.found(marie, 'PAYSLIP'), [payslip]);
        assert.ok(!(await chat.found(marie, 'payslip')).includes(leave));
    });
    it('finds a conversation by the title Marie gave it', async () => {
        const chat = build();
        const id = await chat.converse('marie', ['How many days of leave do I have left?']);
        await chat.conversations.rename(marie, id, 'Payslip of November');
        assert.deepEqual(await chat.found(marie, 'november'), [id]);
    });
    it('finds a conversation by a later message or by the agent’s reply', async () => {
        const chat = build();
        const id = await chat.converse('marie', ['How many days of leave do I have left?', 'And when does my payslip come?'], 'You have 12 days left.');
        assert.deepEqual(await chat.found(marie, 'payslip'), [id]);
        assert.deepEqual(await chat.found(marie, '12 days'), [id]);
    });
    it('lists every active conversation when the search is blank', async () => {
        const chat = build();
        await chat.converse('marie', ['How many days of leave do I have left?']);
        assert.equal((await chat.found(marie, '  ')).length, 1);
    });
    it('searches only the person’s own conversations', async () => {
        const chat = build();
        await chat.converse('marie', ['When does my payslip come?']);
        assert.deepEqual(await chat.found(jean, 'payslip'), []);
    });
    it('never searches the archived conversations, even from the archived list', async () => {
        const chat = build();
        const id = await chat.converse('marie', ['When does my payslip come?']);
        await chat.conversations.archive(marie, id);
        assert.deepEqual(await chat.found(marie, 'payslip'), []);
        await assert.rejects(chat.found(marie, 'payslip', true), { code: 'invalid_page' });
    });
    it('finds a conversation by the answer Marie chose to a question of the agent', async () => {
        const chat = build();
        const id = await chat.converse('marie', ['When does my payslip come?']);
        const questionId = randomUUID();
        await chat.messages.saveQuestion(id, {
            id: questionId,
            role: 'assistant',
            text: 'Which month?',
            question: { toolCallId: 'call-1', choices: ['October', 'November'] }
        });
        await chat.messages.saveAnswer(id, questionId, 'November');
        assert.deepEqual(await chat.found(marie, 'november'), [id]);
    });
    it('refuses a search longer than any word or phrase looked for', async () => {
        const chat = build();
        await assert.rejects(chat.found(marie, 'a'.repeat(MAX_SEARCH_LENGTH + 1)), { code: 'invalid_page' });
        assert.deepEqual(await chat.found(marie, 'a'.repeat(MAX_SEARCH_LENGTH)), []);
    });
    it('does not search the opening message, which Marie never reads', async () => {
        const chat = build();
        const id = await chat.converse('marie', ['How many days of leave do I have left?']);
        const opening: ChatMessage = { id: randomUUID(), role: 'user', text: 'Greet the user.', opening: true };
        await chat.messages.startTurn(id, opening, []);
        assert.deepEqual(await chat.found(marie, 'Greet the user'), []);
    });
    it('pages a search, and refuses the page token of another search', async () => {
        const chat = build();
        const older = await chat.converse('marie', ['When does my payslip come?']);
        await chat.converse('marie', ['How many days of leave do I have left?']);
        const newer = await chat.converse('marie', ['Is my payslip late?']);
        const first = await chat.conversations.list(marie, { archived: false, search: 'payslip', pageSize: '1' });
        assert.deepEqual(
            first.conversations.map(c => c.id),
            [newer]
        );
        const second = await chat.conversations.list(marie, { archived: false, search: 'payslip', pageSize: '1', pageToken: first.nextPageToken });
        assert.deepEqual(
            second.conversations.map(c => c.id),
            [older]
        );
        await assert.rejects(chat.conversations.list(marie, { archived: false, search: 'leave', pageToken: first.nextPageToken }), { code: 'invalid_page' });
        await assert.rejects(chat.conversations.list(marie, { archived: false, pageToken: first.nextPageToken }), { code: 'invalid_page' });
    });
});
