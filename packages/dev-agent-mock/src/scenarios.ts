/**
 * One step of a reply: a piece of text, an agent error, the connection closed without a word, or a call to the
 * application's tool that asks the person the question the test configured.
 */
export type Step = { text: string } | { error: string } | { cut: true } | { ask: true };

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

export const SCENARIOS = {
    reply: { delayMs: 50, steps: [{ text: 'Yes, ' }, { text: 'all is ' }, { text: 'well.' }] },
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
    }
} satisfies Record<string, Scenario>;

export type ScenarioName = keyof typeof SCENARIOS;

export function isScenarioName(name: string): name is ScenarioName {
    return Object.hasOwn(SCENARIOS, name);
}
