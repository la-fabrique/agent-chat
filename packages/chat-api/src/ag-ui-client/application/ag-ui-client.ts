import { ChatError } from '../../shared/errors.ts';
import { answerOf } from '../domain/ask-person.ts';
import { lastUserMessageIsEmpty, type RunEvent, type RunInput } from '../domain/run.ts';
import type { AgentCredentials, AgentRunner } from './ports.ts';

/** Obtained only once the run is sure to be sent, so that no token is asked for a run refused beforehand. */
export type Credentials = () => Promise<AgentCredentials>;

export type AgUiClient = ReturnType<typeof createAgUiClient>;

export function createAgUiClient(deps: { runner: AgentRunner }) {
    const { runner } = deps;

    /** What prevents the run (empty message) is raised before the stream opens; an answer to a question needs no message. */
    async function run(endpoint: URL, input: RunInput, credentials: Credentials, signal: AbortSignal): Promise<AsyncIterable<RunEvent>> {
        if (!answerOf(input) && lastUserMessageIsEmpty(input)) throw new ChatError('empty_message');
        return runner.run(endpoint, input, await credentials(), signal);
    }

    return { run };
}
