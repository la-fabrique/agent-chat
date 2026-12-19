import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import type { AgUiClient, RunEvent, RunInput } from '../src/ag-ui-client/index.ts';
import type { CatalogAgent } from '../src/agent-catalog/index.ts';
import { createAgentRuns } from '../src/conversations/application/agent-runs.ts';
import { createConversations } from '../src/conversations/application/conversations.ts';
import { acceptedFiles, MAX_TOTAL_BYTES } from '../src/conversations/domain/file.ts';
import { inMemoryConversations, inMemoryMessages } from './in-memory-stores.ts';

const PDF = Buffer.from('%PDF-1.7\nsick leave certificate');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

const sent = (name: string, mimeType: string, data: Buffer) => ({ name, mimeType, base64: data.toString('base64') });

describe('files the chat accepts', () => {
    const ids = () => randomUUID();

    it('keeps each accepted file with its bytes, size and type, in order', () => {
        const files = acceptedFiles(
            [sent('certificate.pdf', 'application/pdf', PDF), sent('notes.md', 'text/markdown; charset=utf-8', Buffer.from('# Notes'))],
            ids
        );
        assert.deepEqual(
            files.map(f => [f.name, f.mimeType, f.size]),
            [
                ['certificate.pdf', 'application/pdf', PDF.length],
                ['notes.md', 'text/markdown', 7]
            ]
        );
        assert.deepEqual(files[0]?.data, PDF);
    });
    it('refuses more than 5 files', () => {
        assert.throws(
            () =>
                acceptedFiles(
                    Array.from({ length: 6 }, () => sent('scan.png', 'image/png', PNG)),
                    ids
                ),
            { code: 'too_many_files' }
        );
    });
    it('refuses files over 20 MB in all', () => {
        const half = Buffer.concat([PDF, Buffer.alloc(MAX_TOTAL_BYTES / 2)]);
        assert.throws(() => acceptedFiles([sent('a.pdf', 'application/pdf', half), sent('b.pdf', 'application/pdf', half)], ids), {
            code: 'files_too_large'
        });
    });
    it('refuses a type the chat does not accept', () => {
        assert.throws(() => acceptedFiles([sent('setup.exe', 'application/x-msdownload', Buffer.from('MZ'))], ids), { code: 'file_type_refused' });
    });
    it('refuses a file whose bytes are not of its declared type', () => {
        assert.throws(() => acceptedFiles([sent('certificate.pdf', 'application/pdf', Buffer.from('plain text'))], ids), { code: 'file_type_refused' });
        assert.throws(() => acceptedFiles([sent('data.csv', 'text/csv', PNG)], ids), { code: 'file_type_refused' });
    });
});

describe('files sent to the agent', () => {
    const leave: CatalogAgent = { agent: 'leave', name: 'Leave', description: '', agUiUrl: new URL('http://leave:8080/ag-ui'), auth: { mode: 'none' } };
    const marie = { person: { username: 'marie', name: 'Marie' }, token: 'marie-token' };
    const jean = { person: { username: 'jean', name: 'Jean' }, token: 'jean-token' };
    let received: RunInput[];
    let chat: { runs: ReturnType<typeof createAgentRuns>; conversations: ReturnType<typeof createConversations> };

    beforeEach(() => {
        received = [];
        const agUi: AgUiClient = {
            run: async (_endpoint, input) => {
                received.push(input);
                return (async function* (): AsyncGenerator<RunEvent> {
                    yield { type: 'RUN_STARTED', threadId: input.threadId, runId: input.runId };
                    yield { type: 'TEXT_MESSAGE_CONTENT', messageId: randomUUID(), delta: 'Recorded' };
                    yield { type: 'RUN_FINISHED', threadId: input.threadId, runId: input.runId };
                })();
            }
        };
        const deps = {
            catalog: { list: async () => [leave], find: async () => leave },
            store: inMemoryConversations(),
            messages: inMemoryMessages(),
            tokens: { agentToken: async () => undefined, personTokenFor: async () => undefined },
            clock: { now: () => new Date() },
            ids: { next: randomUUID }
        };
        chat = { runs: createAgentRuns({ ...deps, agUi }), conversations: createConversations(deps) };
    });

    const part = (name: string, mimeType: string, data: Buffer) => ({
        type: mimeType.startsWith('image/') ? 'image' : 'document',
        source: { type: 'data', value: data.toString('base64'), mimeType },
        metadata: { name }
    });
    const message = (text: string, parts: object[] = [], id: string = randomUUID()) => ({ id, role: 'user', content: [{ type: 'text', text }, ...parts] });
    const send = async (threadId: string, sentMessage: ReturnType<typeof message>) => {
        await chat.conversations.addAgent(marie, threadId, 'leave');
        for await (const _ of await chat.runs.run(marie, {
            agent: 'leave',
            input: { threadId, runId: randomUUID(), messages: [sentMessage] },
            language: 'en'
        }));
    };

    it('gives the agent the files with their message, then only their names', async () => {
        const id = randomUUID();
        await send(id, message('Please record this', [part('certificate.pdf', 'application/pdf', PDF), part('scan.png', 'image/png', PNG)]));
        assert.deepEqual(received[0]?.messages.at(-1)?.content, [
            { type: 'text', text: 'Please record this' },
            { type: 'document', source: { type: 'data', value: PDF.toString('base64'), mimeType: 'application/pdf' }, metadata: { name: 'certificate.pdf' } },
            { type: 'image', source: { type: 'data', value: PNG.toString('base64'), mimeType: 'image/png' }, metadata: { name: 'scan.png' } }
        ]);
        await send(id, message('Is it recorded?'));
        assert.deepEqual(received[1]?.messages[0]?.content, [
            { type: 'text', text: 'Please record this' },
            { type: 'text', text: '[Attached file: certificate.pdf (application/pdf)]' },
            { type: 'text', text: '[Attached file: scan.png (image/png)]' }
        ]);
    });
    it('gives the agent the file again when Marie asks for a new reply to its message', async () => {
        const id = randomUUID();
        const withFile = message('', [part('certificate.pdf', 'application/pdf', PDF)]);
        await send(id, withFile);
        await send(id, withFile);
        assert.deepEqual(received[1]?.messages.at(-1)?.content, [
            { type: 'document', source: { type: 'data', value: PDF.toString('base64'), mimeType: 'application/pdf' }, metadata: { name: 'certificate.pdf' } }
        ]);
    });
    it('keeps the files with their message, and opens them for Marie only', async () => {
        const id = randomUUID();
        await send(id, message('Please record this', [part('certificate.pdf', 'application/pdf', PDF)]));
        const [kept] = await chat.conversations.history(marie, id);
        const file = kept?.files?.[0];
        assert.ok(file);
        assert.deepEqual({ ...file, id: '' }, { id: '', name: 'certificate.pdf', mimeType: 'application/pdf', size: PDF.length });
        assert.deepEqual((await chat.conversations.file(marie, id, file.id)).data, PDF);
        await assert.rejects(chat.conversations.file(jean, id, file.id), { code: 'unknown_conversation' });
        await assert.rejects(chat.conversations.file(marie, id, 'unknown'), { code: 'unknown_file' });
    });
    it('refuses a file before the agent receives anything', async () => {
        await assert.rejects(send(randomUUID(), message('Install this', [part('setup.exe', 'application/x-msdownload', Buffer.from('MZ'))])), {
            code: 'file_type_refused'
        });
        assert.equal(received.length, 0);
    });
    it('refuses a file the chat cannot keep, given by a link', async () => {
        const linked = { type: 'document', source: { type: 'url', value: 'https://example.com/a.pdf' }, metadata: { name: 'a.pdf' } };
        await assert.rejects(send(randomUUID(), message('Read this', [linked])), { code: 'invalid_run' });
        assert.equal(received.length, 0);
    });
});
