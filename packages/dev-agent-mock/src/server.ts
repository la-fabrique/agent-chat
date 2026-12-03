import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { EventStream, type RunInput, runInputOf } from './ag-ui.ts';
import { isScenarioName, SCENARIOS, type Scenario, type ScenarioName } from './scenarios.ts';

type Outcome = 'replying' | 'finished' | 'stopped' | 'failed' | 'cut';

interface Run extends RunInput {
    outcome: Outcome;
}

// Each agent has its own address and behaviour, so that one test scenario can talk with several agents at once.
interface Agent {
    scenario: ScenarioName;
    token: string | undefined;
    runs: Run[];
}

const agents = new Map<string, Agent>();

createServer((request, response) => {
    void route(request, response).catch(error => send(response, 500, { error: String(error) }));
}).listen(Number(process.env.PORT ?? 8080));

async function route(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const path = new URL(request.url ?? '/', 'http://mock').pathname;
    const [, root, id, action] = path.split('/');
    if (request.method === 'GET' && path === '/health') send(response, 200, { status: 'ok' });
    else if (root !== 'agents' || id === undefined || id === '') notFound(request, path, response);
    else if (request.method === 'PUT' && action === undefined) configure(id, await readJson(request), response);
    else if (request.method === 'GET' && action === 'runs') sendRuns(id, response);
    else if (request.method === 'POST' && action === 'ag-ui') await run(id, request, response);
    else notFound(request, path, response);
}

function configure(id: string, body: unknown, response: ServerResponse): void {
    const { scenario, token } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
    const name = String(scenario ?? 'reply');
    if (!isScenarioName(name)) {
        send(response, 400, { error: `unknown scenario "${name}"`, scenarios: Object.keys(SCENARIOS) });
        return;
    }
    // A new configuration forgets the previous runs: each test scenario starts from a clean agent.
    agents.set(id, { scenario: name, token: typeof token === 'string' ? token : undefined, runs: [] });
    send(response, 200, { agent: id, scenario: name });
}

function sendRuns(id: string, response: ServerResponse): void {
    const agent = agents.get(id);
    if (agent === undefined) send(response, 404, { error: `agent "${id}" not configured` });
    else send(response, 200, { runs: agent.runs });
}

async function run(id: string, request: IncomingMessage, response: ServerResponse): Promise<void> {
    const agent = agents.get(id);
    if (agent === undefined) return send(response, 404, { error: `agent "${id}" not configured` });
    if (agent.token !== undefined && request.headers.authorization !== `Bearer ${agent.token}`) {
        return send(response, 401, { error: 'invalid or missing bearer token' });
    }
    // Same refusal as Docker Agent's AG-UI server, so that a client forgetting the header fails in tests too.
    if (!request.headers['content-type']?.startsWith('application/json')) {
        return send(response, 415, { error: 'Content-Type must be application/json' });
    }
    const input = runInputOf(await readJson(request));
    if (input === undefined) return send(response, 400, { error: 'threadId, runId and messages are required' });
    const record: Run = { ...input, outcome: 'replying' };
    agent.runs.push(record);
    await play(SCENARIOS[agent.scenario], new EventStream(response, input), response, record);
}

async function play(scenario: Scenario, stream: EventStream, response: ServerResponse, record: Run): Promise<void> {
    // The caller closing the connection is how a reply is stopped in AG-UI.
    response.on('close', () => {
        if (record.outcome === 'replying') record.outcome = 'stopped';
    });
    for (const step of scenario.steps) {
        await sleep(scenario.delayMs);
        if (record.outcome !== 'replying') return;
        if ('error' in step) {
            record.outcome = 'failed';
            return stream.fail(step.error);
        }
        if ('cut' in step) {
            record.outcome = 'cut';
            return stream.cut();
        }
        stream.text(step.text);
    }
    record.outcome = 'finished';
    stream.finish();
}

function notFound(request: IncomingMessage, path: string, response: ServerResponse): void {
    send(response, 404, { error: `${request.method} ${path} not simulated` });
}

async function readJson(request: IncomingMessage): Promise<unknown> {
    const chunks: Buffer[] = [];
    for await (const chunk of request as AsyncIterable<Buffer>) chunks.push(chunk);
    const text = Buffer.concat(chunks).toString('utf8');
    return text === '' ? {} : JSON.parse(text);
}

function send(response: ServerResponse, status: number, body: unknown): void {
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
}
