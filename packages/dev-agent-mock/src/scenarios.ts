/**
 * One step of a reply: a piece of text, a piece of the agent's reasoning, a reasoning the agent keeps encrypted, an agent error, the connection closed without a word, a call to the
 * application's tool that asks the person the question the test configured, or one of the agent's own tools: called
 * with its result at once (`act`), called only (`call`) and given its result later (`result`). `inMessage`: called
 * in the middle of the message being written, which goes on after the result, as AG-UI allows. `wait` lets a step's
 * delay go by, so that an action stays under way.
 */
export type Step =
    | { text: string }
    | { reason: string }
    | { encrypted: true }
    | { error: string }
    | { cut: true }
    | { ask: true }
    | { act: ToolName; inMessage?: true }
    | { call: ToolName }
    | { result: ToolName }
    | { wait: true };

/** The agent's own tools: what it sends each of them and what it gets back. */
export const TOOLS = {
    read_leave_balance: { input: '{"employee":"marie"}', result: '{"days_left":12}' },
    read_team_calendar: { input: '{"team":"hr","week":"2026-12-12"}', result: '{"absent":[]}' },
    read_leave_policy: { input: '{}', result: '{"max_days_in_a_row":15}' }
} satisfies Record<string, { input: string; result: string }>;

export type ToolName = keyof typeof TOOLS;

export interface Scenario {
    steps: Step[];
    /** Wait before each step, so that a test can see the reply grow, or stop it while it is written. */
    delayMs: number;
    /** The rest of the reply, once a run brings the answer to the question. */
    afterAnswer?: Step[];
}

/** The text the agent writes once it has the person's answer. */
export const AFTER_ANSWER = 'Done.';

/** Long enough to leave and reopen the conversation while it is written, short enough to be waited for to its end. */
const SLOW_STEPS = (opening: string) => Array.from({ length: 20 }, (_, index) => ({ text: `${index === 0 ? opening : ''}.` }));

/** An action under way as long as the slow reply above is written. */
const SLOW_ACTION = (tool: ToolName): Step[] => [{ call: tool }, ...Array.from({ length: 20 }, () => ({ wait: true as const })), { result: tool }];

const ANSWER: Step = { text: 'You have 12 days left.' };

/** What the agent thinks before it answers that Marie cannot take three weeks off, in two pieces. */
const REASONING: [Step, Step] = [{ reason: 'Marie has 12 days left; ' }, { reason: 'three weeks is 15 days.' }];

const REFUSAL: Step = { text: 'No, you have 12 days left.' };

export const SCENARIOS = {
    reply: { delayMs: 50, steps: [{ text: 'Yes, ' }, { text: 'all is ' }, { text: 'well.' }] },
    'days-left': { delayMs: 50, steps: [{ text: 'You have 12 ' }, { text: 'days left' }] },
    slow: {
        delayMs: 250,
        steps: SLOW_STEPS('Let me check')
    },
    fail: { delayMs: 50, steps: [{ text: 'Let me check ' }, { error: 'The leave service is down' }] },
    cut: { delayMs: 50, steps: [{ text: 'Let me check ' }, { cut: true }] },
    ask: { delayMs: 50, steps: [{ text: 'Let me check. ' }, { ask: true }], afterAnswer: [{ text: AFTER_ANSWER }] },
    // Writes on, slowly, after its question; once it has the answer, fails before writing anything.
    'ask-then-write': {
        delayMs: 250,
        steps: [{ text: 'Let me check. ' }, { ask: true }, ...SLOW_STEPS('I will book it once you confirm')],
        afterAnswer: [{ error: 'The leave service is down' }]
    },
    act: { delayMs: 50, steps: [{ act: 'read_leave_balance' }, ANSWER] },
    'act-slowly': { delayMs: 250, steps: [...SLOW_ACTION('read_leave_balance'), ANSWER] },
    // AG-UI does not require a tool's result in the stream: the action ends with the reply.
    'act-no-result': { delayMs: 50, steps: [{ call: 'read_leave_balance' }, ANSWER] },
    'act-in-message': { delayMs: 50, steps: [{ text: 'Let me check. ' }, { act: 'read_leave_balance', inMessage: true }, ANSWER] },
    'act-fail': { delayMs: 50, steps: [{ call: 'read_leave_balance' }, { error: 'The leave service is down' }] },
    'act-three': {
        delayMs: 50,
        steps: [{ act: 'read_leave_balance' }, { act: 'read_team_calendar' }, { act: 'read_leave_policy' }, { text: 'Yes, you can.' }]
    },
    'act-write-act': {
        delayMs: 50,
        steps: [{ act: 'read_leave_balance' }, { text: 'You have 12 days left. ' }, { act: 'read_team_calendar' }, { text: 'Nobody is away.' }]
    },
    'act-then-ask': { delayMs: 50, steps: [{ act: 'read_leave_balance' }, { ask: true }], afterAnswer: [{ text: AFTER_ANSWER }] },
    // The address arrives in two pieces: it must turn into a link once whole, while the reply is written.
    link: { delayMs: 50, steps: [{ text: 'The policy is here: https://intranet.' }, { text: 'example.com/hr/leave-policy' }] },
    'unsafe-link': { delayMs: 50, steps: [{ text: 'Read [the leave policy](javascript:alert(1)) first.' }] },
    think: { delayMs: 50, steps: [...REASONING, REFUSAL] },
    // The agent thinks as long as the slow reply above is written, between the two pieces of its reasoning.
    'think-slowly': { delayMs: 250, steps: [REASONING[0], ...Array.from({ length: 20 }, () => ({ wait: true as const })), REASONING[1], REFUSAL] },
    // Replies as `reply` does, once it has kept its reasoning to itself.
    'think-unreadably': { delayMs: 50, steps: [{ encrypted: true }, { text: 'Yes, all is well.' }] },
    // The second action joins the first one's line while the first is still open in the browser.
    'act-twice-slowly': { delayMs: 250, steps: [...SLOW_ACTION('read_leave_balance'), ...SLOW_ACTION('read_team_calendar'), ANSWER] }
} satisfies Record<string, Scenario>;

export type ScenarioName = keyof typeof SCENARIOS;

export function isScenarioName(name: string): name is ScenarioName {
    return Object.hasOwn(SCENARIOS, name);
}
