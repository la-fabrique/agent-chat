// Agents reached through the AG-UI client (@ag-ui/client): one HTTP POST per run, events read from the response
// stream. The agent's token and the person's are only sent to the origin where the catalog places the agent: any other
// address, redirects included, is not called. The person's token travels in the header that proxies and Docker Agent
// use to pass a user's access token on (`X-Forwarded-Access-Token`), never in the run itself.
import { HttpAgent, type RunAgentInput } from '@ag-ui/client';
import { logError } from '../../observability/index.ts';
import { ChatError } from '../../shared/errors.ts';
import type { AgentCredentials, AgentRunner } from '../application/ports.ts';
import type { RunEvent } from '../domain/run.ts';

type Observer<T> = { next(value: T): void; error(error: unknown): void; complete(): void };
type Source<T> = { subscribe(observer: Observer<T>): { unsubscribe(): void } };

export function createHttpAgentRunner(): AgentRunner {
    return {
        run(endpoint, input, credentials, signal) {
            const agent = new HttpAgent({
                url: endpoint.href,
                headers: headersOf(credentials),
                fetch: guardedFetch(endpoint.origin, signal)
            });
            return eventsOf(agent.run(input as RunAgentInput), signal);
        }
    };
}

function headersOf({ bearer, personToken }: AgentCredentials): Record<string, string> {
    return {
        ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
        ...(personToken ? { 'x-forwarded-access-token': personToken } : {})
    };
}

function guardedFetch(origin: string, signal: AbortSignal) {
    return async (url: string, init: RequestInit): Promise<Response> => {
        if (new URL(url).origin !== origin) throw new ChatError('agent_not_offered');
        // The browser that leaves must cut the call to the agent, whatever signal the client sets on its own.
        const signals = init.signal ? [init.signal, signal] : [signal];
        try {
            return cutBy(signal, await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.any(signals) }));
        } catch (e) {
            throw signal.aborted ? e : new ChatError('agent_unreachable');
        }
    };
}

/**
 * The response, its body closed by the signal itself: once a response has started, Node may garbage-collect what links
 * the signal given to fetch to the connection, and a stopped agent would write its reply to the end.
 */
function cutBy(signal: AbortSignal, response: Response): Response {
    if (!response.body) return response;
    const { status, statusText, headers } = response;
    return new Response(response.body.pipeThrough(new TransformStream(), { signal }), { status, statusText, headers });
}

/** The client hands out an Observable; the chat pulls events at the pace its own HTTP response is written. */
async function* eventsOf(source: Source<unknown>, signal: AbortSignal): AsyncGenerator<RunEvent> {
    const queue: RunEvent[] = [];
    let ended = false;
    let failure: { error: unknown } | undefined;
    let wake: (() => void) | undefined;
    const notify = () => {
        wake?.();
        wake = undefined;
    };
    const subscription = source.subscribe({
        next: event => {
            queue.push(event as RunEvent);
            notify();
        },
        error: error => {
            failure = { error };
            ended = true;
            notify();
        },
        complete: () => {
            ended = true;
            notify();
        }
    });
    // Stopped, the run ends at once: the client may notice its aborted request only later, and what the agent
    // sends meanwhile must not be kept.
    signal.addEventListener('abort', notify, { once: true });
    try {
        while (!signal.aborted) {
            const event = queue.shift();
            if (event) yield event;
            else if (ended) break;
            else await new Promise<void>(resolve => (wake = resolve));
        }
        if (failure && !signal.aborted) throw asChatError(failure.error);
    } finally {
        signal.removeEventListener('abort', notify);
        subscription.unsubscribe();
    }
}

/**
 * ChatError raised by the guarded fetch: kept; any other failure (HTTP status, unreadable stream): agent error. Its
 * reason is technical and in no language of the person: logged, not shown.
 */
function asChatError(e: unknown): unknown {
    if (e instanceof ChatError || (e instanceof Error && e.name === 'AbortError')) return e;
    logError('agent.run_failed', { reason: e instanceof Error ? e.message : String(e) });
    return new ChatError('agent_error');
}
