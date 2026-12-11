import type { RunEvent, RunInput } from '../domain/run.ts';

/**
 * `bearer`: the token the agent requires, none when it requires none. `personToken`: the person's token issued for the
 * audience the agent declares, only for an agent that needs to know who writes.
 */
export type AgentCredentials = { bearer?: string; personToken?: string };

export interface AgentRunner {
    /**
     * Events of the run, as the agent streams them. Errors are ChatError: agent unreachable, or error returned by the
     * agent.
     */
    run(endpoint: URL, input: RunInput, credentials: AgentCredentials, signal: AbortSignal): AsyncIterable<RunEvent>;
}
