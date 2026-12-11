import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { bringsAnswer, EventStream, offersAskPerson, type Question, type RunInput, runInputOf } from './ag-ui.ts';
import { isScenarioName, SCENARIOS, type ScenarioName, type Step, TOOLS } from './scenarios.ts';

type Outcome = 'replying' | 'finished' | 'stopped' | 'failed' | 'cut';

interface Run extends RunInput {
    outcome: Outcome;
    /** The person's token the chat forwarded, as a tool of the agent would get it. */
    personToken?: string;
}

// Each agent has its own address and behaviour, so that one test scenario can talk with several agents at once.
interface Agent {
    scenario: ScenarioName;
    token: string | undefined;
    question: Question | undefined;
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
    const { scenario, token, question } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
    const name = String(scenario ?? 'reply');
    if (!isScenarioName(name)) {
        send(response, 400, { error: `unknown scenario "${name}"`, scenarios: Object.keys(SCENARIOS) });
        return;
    }
    // A new configuration forgets the previous runs: each test scenario starts from a clean agent.
    agents.set(id, { scenario: name, token: typeof token === 'string' ? token : undefined, question: questionOf(question), runs: [] });
    send(response, 200, { agent: id, scenario: name });
}

function questionOf(body: unknown): Question | undefined {
    if (typeof body !== 'object' || body === null) return undefined;
    const { question, choices } = body as Record<string, unknown>;
    if (typeof question !== 'string' || !Array.isArray(choices) || !choices.every(c => typeof c === 'string')) return undefined;
    return { question, choices };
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
    const personToken = request.headers['x-forwarded-access-token'];
    const record: Run = { ...input, outcome: 'replying', ...(typeof personToken === 'string' ? { personToken } : {}) };
    agent.runs.push(record);
    const scenario: { delayMs: number; steps: Step[]; afterAnswer?: Step[] } = SCENARIOS[agent.scenario];
    const steps = bringsAnswer(input) ? (scenario.afterAnswer ?? scenario.steps) : scenario.steps;
    await play({ delayMs: scenario.delayMs, steps, question: agent.question }, new EventStream(response, input), response, record);
}

// A model calls only the tools it is offered: without the application's tool, the agent asks nothing.
async function play(
    { delayMs, steps, question }: { delayMs: number; steps: Step[]; question: Question | undefined },
    stream: EventStream,
    response: ServerResponse,
    record: Run
): Promise<void> {
    // The caller closing the connection is how a reply is stopped in AG-UI.
    response.on('close', () => {
        if (record.outcome === 'replying') record.outcome = 'stopped';
    });
    for (const step of steps) {
        await sleep(delayMs);
        if (record.outcome !== 'replying') return;
        if ('error' in step) {
            record.outcome = 'failed';
            return stream.fail(step.error);
        }
        if ('cut' in step) {
            record.outcome = 'cut';
            return stream.cut();
        }
        if ('ask' in step) {
            if (question && offersAskPerson(record)) stream.ask(question);
            continue;
        }
        if ('text' in step) stream.text(step.text);
        else if ('reason' in step) stream.reason(step.reason);
        else if ('encrypted' in step) stream.encrypted();
        else act(step, stream);
    }
    record.outcome = 'finished';
    stream.finish();
}

function act(
    step: Exclude<Step, { text: string } | { reason: string } | { encrypted: true } | { error: string } | { cut: true } | { ask: true }>,
    stream: EventStream
): void {
    if ('wait' in step) return;
    const tool = 'act' in step ? step.act : 'call' in step ? step.call : step.result;
    if (!('inMessage' in step)) stream.endMessage();
    if (!('result' in step)) stream.call(tool, TOOLS[tool].input);
    if (!('call' in step)) stream.result(tool, TOOLS[tool].result);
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
