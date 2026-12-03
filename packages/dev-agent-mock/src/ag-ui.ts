import { randomUUID } from 'node:crypto';
import type { ServerResponse } from 'node:http';

// The subset of the AG-UI RunAgentInput the mock reads: who calls, and the conversation it sends.
export interface RunInput {
    threadId: string;
    runId: string;
    messages: unknown[];
}

export function runInputOf(body: unknown): RunInput | undefined {
    if (typeof body !== 'object' || body === null) return undefined;
    const { threadId, runId, messages } = body as Record<string, unknown>;
    if (typeof threadId !== 'string' || typeof runId !== 'string' || !Array.isArray(messages)) return undefined;
    return { threadId, runId, messages };
}

/** AG-UI events over Server-Sent Events, in the order a real agent sends them for one text reply. */
export class EventStream {
    readonly #response: ServerResponse;
    readonly #input: RunInput;
    #messageId: string | undefined;

    constructor(response: ServerResponse, input: RunInput) {
        this.#response = response;
        this.#input = input;
        response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
        this.#send({ type: 'RUN_STARTED', threadId: input.threadId, runId: input.runId });
    }

    text(delta: string): void {
        if (this.#messageId === undefined) {
            this.#messageId = randomUUID();
            this.#send({ type: 'TEXT_MESSAGE_START', messageId: this.#messageId, role: 'assistant' });
        }
        this.#send({ type: 'TEXT_MESSAGE_CONTENT', messageId: this.#messageId, delta });
    }

    finish(): void {
        this.#endMessage();
        this.#send({ type: 'RUN_FINISHED', threadId: this.#input.threadId, runId: this.#input.runId });
        this.#response.end();
    }

    fail(message: string): void {
        this.#endMessage();
        this.#send({ type: 'RUN_ERROR', message, code: 'run_failed', runId: this.#input.runId });
        this.#response.end();
    }

    /** Closes the connection in the middle of the reply, as a network failure would. */
    cut(): void {
        this.#response.destroy();
    }

    #endMessage(): void {
        if (this.#messageId !== undefined) this.#send({ type: 'TEXT_MESSAGE_END', messageId: this.#messageId });
        this.#messageId = undefined;
    }

    #send(event: Record<string, unknown>): void {
        this.#response.write(`data: ${JSON.stringify(event)}\n\n`);
    }
}
