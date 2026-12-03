// The agent the scenarios talk to: told how to behave on its next runs, then asked what it received.

/** How the agent replies: in full, slowly enough to be stopped or left, with an error, or cut off without a word. */
export type Behaviour = 'reply' | 'slow' | 'fail' | 'cut';

/** The texts the agent writes, piece by piece, when it replies in full or slowly. */
export const FULL_REPLY = 'Yes, all is well.';
export const SLOW_REPLY = `Let me check${'.'.repeat(20)}`;

export type ReceivedMessage = { id: string; role: string; content?: string };
export type AgentRun = { threadId: string; messages: ReceivedMessage[]; outcome: 'replying' | 'finished' | 'stopped' | 'failed' | 'cut' };

export class AgentMock {
    private readonly url: string;

    constructor(url: string) {
        this.url = url;
    }

    /** Also forgets the runs received so far. With a token, a run that does not present it is refused. */
    async behave(agent: string, behaviour: Behaviour, token?: string): Promise<void> {
        const response = await fetch(`${this.url}/agents/${agent}`, {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ scenario: behaviour, token })
        });
        if (!response.ok) throw new Error(`agent mock refused ${behaviour} for ${agent} (${response.status})`);
    }

    async runs(agent: string): Promise<AgentRun[]> {
        const response = await fetch(`${this.url}/agents/${agent}/runs`);
        if (!response.ok) throw new Error(`agent mock has no runs for ${agent} (${response.status})`);
        return ((await response.json()) as { runs: AgentRun[] }).runs;
    }
}
