// The frontend tool the chat offers every agent to ask the person a question before it acts. The agent decides when
// to call it and words the question and its choices; the call stays pending at the agent until a later run carries
// its result: the person's choice, or a note that the person wrote a new message instead of answering.
import type { RunEvent, RunInput, RunMessage } from './run.ts';

export const ASK_PERSON = 'ask_person';

export const askPersonTool = {
    name: ASK_PERSON,
    description:
        'Ask the person a question and let them pick one of the choices, for example to confirm an action before doing it. ' +
        'The result is the choice the person picked.',
    parameters: {
        type: 'object',
        required: ['question', 'choices'],
        additionalProperties: false,
        properties: {
            question: { type: 'string', description: 'The question, as the person reads it.' },
            choices: { type: 'array', items: { type: 'string' }, minItems: 2, description: 'The answers the person can pick.' }
        }
    }
};

/** The agent gets the tools of the chat, never the browser's: a forged tool cannot reach the agent. */
export const withChatTools = (input: RunInput): RunInput => ({ ...input, tools: [askPersonTool] });

/** Result given to a question the person left for a new message: every call gets a result before the model goes on. */
export const NO_ANSWER = 'The person did not answer this question and wrote a new message instead.';

export type AskedQuestion = { toolCallId: string; question: string; choices: string[] };

/** Calls to `ask_person` being streamed in a run, by call id: their arguments come in pieces. */
export type AskCalls = Map<string, string>;

/**
 * Follows the calls to `ask_person` in the agent's events; returns the question once its call ends. A call whose
 * arguments are not a question with at least two distinct choices asks nothing.
 */
export function askedQuestion(calls: AskCalls, event: RunEvent): AskedQuestion | undefined {
    const { toolCallId } = event;
    if (typeof toolCallId !== 'string') return undefined;
    if (event.type === 'TOOL_CALL_START' && event.toolCallName === ASK_PERSON) calls.set(toolCallId, '');
    const args = calls.get(toolCallId);
    if (args === undefined) return undefined;
    if (event.type === 'TOOL_CALL_ARGS' && typeof event.delta === 'string') calls.set(toolCallId, args + event.delta);
    if (event.type !== 'TOOL_CALL_END') return undefined;
    calls.delete(toolCallId);
    return questionOf(toolCallId, args);
}

function questionOf(toolCallId: string, args: string): AskedQuestion | undefined {
    let parsed: unknown;
    try {
        parsed = JSON.parse(args);
    } catch {
        return undefined;
    }
    if (typeof parsed !== 'object' || parsed === null) return undefined;
    const { question, choices } = parsed as { question?: unknown; choices?: unknown };
    if (typeof question !== 'string' || !question.trim() || !Array.isArray(choices)) return undefined;
    if (!choices.every(c => typeof c === 'string' && c.trim()) || new Set(choices).size !== choices.length || choices.length < 2) return undefined;
    return { toolCallId, question, choices };
}

/** The answer the web app sends: a tool result, as the last message of its run, that names the question by the chat's id. */
export function answerOf(input: RunInput): { toolCallId: string; choice: string } | undefined {
    const last = input.messages.at(-1);
    if (last?.role !== 'tool' || typeof last.toolCallId !== 'string' || typeof last.content !== 'string') return undefined;
    return { toolCallId: last.toolCallId, choice: last.content };
}

/**
 * The question as the agent sees it again in the history, under the chat's message id: its call, then its result when
 * it has one.
 */
export function questionMessages(id: string, asked: AskedQuestion, result: string | undefined): RunMessage[] {
    const call: RunMessage = {
        id,
        role: 'assistant',
        toolCalls: [
            {
                id: asked.toolCallId,
                type: 'function',
                function: { name: ASK_PERSON, arguments: JSON.stringify({ question: asked.question, choices: asked.choices }) }
            }
        ]
    };
    if (result === undefined) return [call];
    return [call, { id: `${id}-result`, role: 'tool', toolCallId: asked.toolCallId, content: result }];
}
