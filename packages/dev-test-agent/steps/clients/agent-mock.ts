// The agent the scenarios talk to: told how to behave on its next runs, then asked what it received.

/**
 * How the agent replies: in full, slowly enough to be stopped or left, with an error, cut off without a word, or by
 * asking the person a question through the chat's tool before it goes on, or asking, writing on slowly, then failing once
 * it has the answer. The `act` behaviours run the agent's own tools (leave balance, team calendar, leave policy) first.
 */
export type Behaviour =
    | 'reply'
    | 'slow'
    | 'fail'
    | 'cut'
    | 'ask'
    | 'ask-then-write'
    | 'act'
    | 'act-slowly'
    | 'act-no-result'
    | 'act-in-message'
    | 'act-fail'
    | 'act-three'
    | 'act-write-act'
    | 'act-then-ask'
    | 'act-twice-slowly';

/** The question the agent asks when it behaves as `ask`. */
export type Question = { question: string; choices: string[] };

/** The texts the agent writes, piece by piece, when it replies in full or slowly. */
export const FULL_REPLY = 'Yes, all is well.';
export const SLOW_REPLY = `Let me check${'.'.repeat(20)}`;
/** What the agent writes once it has the person's answer. */
export const AFTER_ANSWER = 'Done.';
/** What the agent writes after its question when it behaves as `ask-then-write`. */
export const AFTER_QUESTION = `I will book it once you confirm${'.'.repeat(20)}`;

/** What the agent writes after its actions when it behaves as `act`. */
export const AFTER_ACTIONS = 'You have 12 days left.';

export type ReceivedMessage = { id: string; role: string; content?: string; toolCalls?: { id: string }[]; toolCallId?: string };
export type AgentRun = {
    threadId: string;
    messages: ReceivedMessage[];
    tools: { name: string }[];
    outcome: 'replying' | 'finished' | 'stopped' | 'failed' | 'cut';
};

export class AgentMock {
    private readonly url: string;

    constructor(url: string) {
        this.url = url;
    }

    /** Also forgets the runs received so far. With a token, a run that does not present it is refused. */
    async behave(agent: string, behaviour: Behaviour, token?: string, question?: Question): Promise<void> {
        const response = await fetch(`${this.url}/agents/${agent}`, {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ scenario: behaviour, token, question })
        });
        if (!response.ok) throw new Error(`agent mock refused ${behaviour} for ${agent} (${response.status})`);
    }

    async runs(agent: string): Promise<AgentRun[]> {
        const response = await fetch(`${this.url}/agents/${agent}/runs`);
        if (!response.ok) throw new Error(`agent mock has no runs for ${agent} (${response.status})`);
        return ((await response.json()) as { runs: AgentRun[] }).runs;
    }
}
