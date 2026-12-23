import type { Readable } from 'node:stream';

/**
 * Reads and drops what is left of a refused request's body. Answering while the client still writes closes the
 * connection under it: it gets a network error instead of the reason of the refusal. Bounded in bytes and in time, so
 * that a client that never stops writing does not hold the connection.
 */
export function dropUnreadBody(body: Readable, { maxBytes, timeoutMs }: { maxBytes: number; timeoutMs: number }): Promise<void> {
    if (body.readableEnded || body.destroyed) return Promise.resolve();
    return new Promise(resolve => {
        let dropped = 0;
        const onData = (chunk: Buffer) => {
            dropped += chunk.length;
            if (dropped > maxBytes) done();
        };
        const done = () => {
            clearTimeout(timer);
            body.off('data', onData).off('end', done).off('close', done);
            body.pause();
            resolve();
        };
        const timer = setTimeout(done, timeoutMs);
        // Kept after the end: a client that leaves midway must not raise an unhandled error.
        body.on('error', done);
        body.on('data', onData).on('end', done).on('close', done);
        body.resume();
    });
}
