// The web app's request is checked against the AG-UI schema before anything is relayed: the agent never receives
// an input the protocol does not allow.
import { RunAgentInputSchema } from '@ag-ui/core/schemas';
import { ChatError } from '../../shared/errors.ts';
import type { RunInput } from '../domain/run.ts';

export function parseRunInput(body: unknown): RunInput {
    const parsed = RunAgentInputSchema.safeParse(body);
    if (!parsed.success) throw new ChatError('invalid_run');
    return parsed.data as RunInput;
}
