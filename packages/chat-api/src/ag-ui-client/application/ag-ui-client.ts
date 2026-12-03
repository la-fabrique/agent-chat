import { ChatError } from '../../shared/errors.ts';
import { lastUserText, type RunEvent, type RunInput } from '../domain/run.ts';
import type { AgentRunner } from './ports.ts';

/** Token the agent requires; undefined when it requires none. */
export type Credentials = () => Promise<string | undefined>;

export type AgUiClient = ReturnType<typeof createAgUiClient>;

export function createAgUiClient(deps: { runner: AgentRunner }) {
    const { runner } = deps;

    /** What prevents the run (empty message) is raised before the stream opens. */
    async function run(endpoint: URL, input: RunInput, credentials: Credentials, signal: AbortSignal): Promise<AsyncIterable<RunEvent>> {
        if (!lastUserText(input).trim()) throw new ChatError('empty_message');
        return runner.run(endpoint, input, await credentials(), signal);
    }

    return { run };
}
