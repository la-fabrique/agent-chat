import { randomUUID } from 'node:crypto';
import type { ServerResponse } from 'node:http';

// The subset of the AG-UI RunAgentInput the mock reads: who calls, the conversation it sends, and the tools the
// application offers the agent.
export interface RunInput {
    threadId: string;
    runId: string;
    messages: unknown[];
    tools: unknown[];
}

/** A question the agent asks the person through the application's tool. */
export interface Question {
    question: string;
    choices: string[];
}

/** The application's tool through which the agent asks the person. */
export const ASK_PERSON = 'ask_person';

export function runInputOf(body: unknown): RunInput | undefined {
    if (typeof body !== 'object' || body === null) return undefined;
    const { threadId, runId, messages, tools } = body as Record<string, unknown>;
    if (typeof threadId !== 'string' || typeof runId !== 'string' || !Array.isArray(messages)) return undefined;
    return { threadId, runId, messages, tools: Array.isArray(tools) ? tools : [] };
}

/**
 * A run that brings the result of a tool call, rather than a new message of the person. The result follows the call,
 * so text the agent wrote after its call may come after it.
 */
export function bringsAnswer(input: RunInput): boolean {
    const roles = input.messages.map(m => (typeof m === 'object' && m !== null && 'role' in m ? m.role : undefined));
    return roles.lastIndexOf('tool') > roles.lastIndexOf('user');
}

export function offersAskPerson(input: RunInput): boolean {
    return input.tools.some(tool => typeof tool === 'object' && tool !== null && 'name' in tool && tool.name === ASK_PERSON);
}

/** AG-UI events over Server-Sent Events, in the order a real agent sends them for one text reply. */
export class EventStream {
    readonly #response: ServerResponse;
    readonly #input: RunInput;
    #messageId: string | undefined;
    #reasoningId: string | undefined;
    readonly #pending: string[] = [];
    readonly #calls = new Map<string, string>();
    #callCount = 0;

    constructor(response: ServerResponse, input: RunInput) {
        this.#response = response;
        this.#input = input;
        response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
        this.#send({ type: 'RUN_STARTED', threadId: input.threadId, runId: input.runId });
    }

    text(delta: string): void {
        this.endReasoning();
        if (this.#messageId === undefined) {
            this.#messageId = randomUUID();
            this.#send({ type: 'TEXT_MESSAGE_START', messageId: this.#messageId, role: 'assistant' });
        }
        this.#send({ type: 'TEXT_MESSAGE_CONTENT', messageId: this.#messageId, delta });
    }

    /** A piece of the agent's reasoning, in a reasoning phase of its own that the next step closes. */
    reason(delta: string): void {
        this.#endText();
        if (this.#reasoningId === undefined) {
            this.#reasoningId = randomUUID();
            this.#send({ type: 'REASONING_START', messageId: this.#reasoningId });
            this.#send({ type: 'REASONING_MESSAGE_START', messageId: this.#reasoningId, role: 'reasoning' });
        }
        this.#send({ type: 'REASONING_MESSAGE_CONTENT', messageId: this.#reasoningId, delta });
    }

    /** A reasoning the agent keeps to itself: only its encrypted value, no text the person could read. */
    encrypted(): void {
        this.endMessage();
        const messageId = randomUUID();
        this.#send({ type: 'REASONING_START', messageId });
        this.#send({ type: 'REASONING_ENCRYPTED_VALUE', subtype: 'message', entityId: messageId, encryptedValue: 'opaque' });
        this.#send({ type: 'REASONING_END', messageId });
    }

    /** Calls the application's tool; the run then finishes, waiting for the person's answer in a later run. */
    ask(question: Question): void {
        this.endMessage();
        const toolCallId = `call_${randomUUID()}`;
        this.#send({ type: 'TOOL_CALL_START', toolCallId, toolCallName: ASK_PERSON });
        this.#send({ type: 'TOOL_CALL_ARGS', toolCallId, delta: JSON.stringify(question) });
        this.#send({ type: 'TOOL_CALL_END', toolCallId });
        this.#pending.push(toolCallId);
    }

    /**
     * Calls one of the agent's own tools; its result comes with `result`. Calls are numbered afresh on every run, as
     * some agents do: the same call id comes back in each reply.
     */
    call(tool: string, input: string): void {
        const toolCallId = `call_${++this.#callCount}`;
        this.#calls.set(tool, toolCallId);
        this.#send({ type: 'TOOL_CALL_START', toolCallId, toolCallName: tool });
        this.#send({ type: 'TOOL_CALL_ARGS', toolCallId, delta: input });
        this.#send({ type: 'TOOL_CALL_END', toolCallId });
    }

    result(tool: string, content: string): void {
        const toolCallId = this.#calls.get(tool);
        if (toolCallId === undefined) return;
        this.#send({ type: 'TOOL_CALL_RESULT', messageId: randomUUID(), toolCallId, content, role: 'tool' });
    }

    finish(): void {
        this.endMessage();
        const outcome = this.#pending.length > 0 ? { outcome: { type: 'success', pendingToolCallIds: this.#pending } } : {};
        this.#send({ type: 'RUN_FINISHED', threadId: this.#input.threadId, runId: this.#input.runId, ...outcome });
        this.#response.end();
    }

    fail(message: string): void {
        this.endMessage();
        this.#send({ type: 'RUN_ERROR', message, code: 'run_failed', runId: this.#input.runId });
        this.#response.end();
    }

    /** Closes the connection in the middle of the reply, as a network failure would. */
    cut(): void {
        this.#response.destroy();
    }

    endMessage(): void {
        this.endReasoning();
        this.#endText();
    }

    #endText(): void {
        if (this.#messageId !== undefined) this.#send({ type: 'TEXT_MESSAGE_END', messageId: this.#messageId });
        this.#messageId = undefined;
    }

    endReasoning(): void {
        if (this.#reasoningId === undefined) return;
        this.#send({ type: 'REASONING_MESSAGE_END', messageId: this.#reasoningId });
        this.#send({ type: 'REASONING_END', messageId: this.#reasoningId });
        this.#reasoningId = undefined;
    }

    #send(event: Record<string, unknown>): void {
        this.#response.write(`data: ${JSON.stringify(event)}\n\n`);
    }
}
