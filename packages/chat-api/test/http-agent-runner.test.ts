import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { createHttpAgentRunner } from '../src/ag-ui-client/adapters/http-agent-runner.ts';

setFlagsFromString('--expose-gc');
const collectGarbage = runInNewContext('gc') as () => void;

describe('call to an agent', () => {
    // An agent that starts its reply and never ends it: only the chat closing the connection does.
    let reply: ServerResponse;
    const agent = createServer((_req, res) => {
        reply = res;
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write(`data: ${JSON.stringify({ type: 'RUN_STARTED', threadId: 'thread', runId: 'run' })}\n\n`);
    });
    before(() => new Promise<void>(resolve => agent.listen(0, '127.0.0.1', resolve)));
    after(() => {
        agent.closeAllConnections();
        agent.close();
    });

    it('is cut by a stop, even after a garbage collection during the reply', async () => {
        const url = new URL(`http://127.0.0.1:${(agent.address() as AddressInfo).port}/`);
        const stop = new AbortController();
        const input = { threadId: 'thread', runId: 'run', messages: [], tools: [], context: [], state: {}, forwardedProps: {} };
        const events = createHttpAgentRunner().run(url, input, {}, stop.signal);
        await events[Symbol.asyncIterator]().next();
        // Signals are released over several turns of the event loop.
        for (let pass = 0; pass < 3; pass++) {
            collectGarbage();
            await wait(10);
        }
        const closed = once(reply, 'close', { signal: AbortSignal.timeout(2000) });
        stop.abort();
        await assert.doesNotReject(closed, 'the agent goes on writing');
    });
});
