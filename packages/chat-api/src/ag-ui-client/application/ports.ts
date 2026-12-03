import type { RunEvent, RunInput } from '../domain/run.ts';

export interface AgentRunner {
    /**
     * Events of the run, as the agent streams them. Errors are ChatError: agent unreachable, or error returned by the
     * agent. `bearer`: the token the agent requires, none when it requires none.
     */
    run(endpoint: URL, input: RunInput, bearer: string | undefined, signal: AbortSignal): AsyncIterable<RunEvent>;
}
