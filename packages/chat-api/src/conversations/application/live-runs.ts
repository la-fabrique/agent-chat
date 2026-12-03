// Runs in progress, held in memory by conversation. A run lives apart from the browser connections that follow it:
// a browser that leaves only stops following, and one that comes back gets every event of the run from the start.
// Held in memory, they are only found again on the same chat API instance.
import { ChatError } from '../../shared/errors.ts';

export type LiveRun<E> = {
    readonly owner: string;
    /** Aborted by a stop: closes the connection to the agent, which cancels its run. */
    readonly signal: AbortSignal;
    push(event: E): void;
    /** Every event of the run from the start, then the next ones until the run ends. */
    follow(): AsyncGenerator<E>;
};

type Entry<E> = LiveRun<E> & { abort(): void; end(): void; ended: Promise<void> };

export type LiveRuns<E> = ReturnType<typeof createLiveRuns<E>>;

export function createLiveRuns<E>() {
    const runs = new Map<string, Entry<E>>();

    /**
     * Takes the conversation's single run slot; synchronous, so that two requests at once cannot both get it.
     * Another person's run is unknown to the caller.
     */
    function reserve(conversationId: string, owner: string): LiveRun<E> {
        const running = runs.get(conversationId);
        if (running) throw new ChatError(running.owner === owner ? 'reply_in_progress' : 'unknown_conversation');
        const entry = createEntry<E>(owner);
        runs.set(conversationId, entry);
        return entry;
    }

    /** Frees the slot, then ends the run for those who follow or stop it. */
    function release(conversationId: string): void {
        const entry = runs.get(conversationId);
        runs.delete(conversationId);
        entry?.end();
    }

    /** The caller's run on the conversation; another person's is unknown to them. */
    function find(conversationId: string, owner: string): LiveRun<E> | undefined {
        const entry = runs.get(conversationId);
        if (entry && entry.owner !== owner) throw new ChatError('unknown_conversation');
        return entry;
    }

    /** Resolves once the run has ended and its reply is saved. */
    async function stop(conversationId: string, owner: string): Promise<void> {
        find(conversationId, owner);
        const entry = runs.get(conversationId);
        if (!entry) return;
        entry.abort();
        await entry.ended;
    }

    return { reserve, release, find, stop };
}

function createEntry<E>(owner: string): Entry<E> {
    const events: E[] = [];
    const controller = new AbortController();
    let done = false;
    let wake = Promise.withResolvers<void>();
    const ended = Promise.withResolvers<void>();
    const notify = () => {
        wake.resolve();
        wake = Promise.withResolvers<void>();
    };
    return {
        owner,
        signal: controller.signal,
        ended: ended.promise,
        push(event) {
            events.push(event);
            notify();
        },
        abort: () => controller.abort(),
        end() {
            done = true;
            notify();
            ended.resolve();
        },
        async *follow() {
            for (let next = 0; ; ) {
                const waiting = wake.promise;
                while (next < events.length) yield events[next++] as E;
                if (done) return;
                await waiting;
            }
        }
    };
}
