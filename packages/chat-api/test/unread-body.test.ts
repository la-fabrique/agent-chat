import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { describe, it } from 'node:test';
import { dropUnreadBody } from '../src/conversations/adapters/unread-body.ts';

const LIMITS = { maxBytes: 1024, timeoutMs: 10_000 };

describe('the unread body of a refused request', () => {
    it('is read to its end before the refusal is answered', async () => {
        const body = new PassThrough();
        let answered = false;
        const dropped = dropUnreadBody(body, LIMITS).then(() => {
            answered = true;
        });
        body.write(Buffer.alloc(100));
        await new Promise(setImmediate);
        assert.equal(answered, false);
        body.end(Buffer.alloc(100));
        await dropped;
        assert.equal(body.readableEnded, true);
    });
    it('is left once it goes over the bytes allowed', async () => {
        const body = new PassThrough();
        body.write(Buffer.alloc(2048));
        await dropUnreadBody(body, LIMITS);
        assert.equal(body.readableEnded, false);
    });
    it('is left once the client takes too long', async () => {
        await dropUnreadBody(new PassThrough(), { ...LIMITS, timeoutMs: 10 });
    });
    it('is left when the client goes away', async () => {
        const body = new PassThrough();
        const dropped = dropUnreadBody(body, LIMITS);
        body.destroy(new Error('aborted'));
        await dropped;
    });
    it('is not waited for when it was already read', async () => {
        const body = new PassThrough();
        body.resume().end();
        await new Promise(resolve => body.once('end', resolve));
        await dropUnreadBody(body, LIMITS);
    });
});
