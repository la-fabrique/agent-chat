// Runs in progress, held in memory by conversation and agent: an agent writes at most one reply at a time in a
// conversation. A run lives apart from the browser connections that follow it: a browser that leaves only stops
// following, and one that comes back gets every event of the run from the start. Held in memory, they are only found
// again on the same chat API instance.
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

/** The reply an agent writes in a conversation. */
export type RunSlot = { conversationId: string; agent: string };

export type LiveRuns<E> = ReturnType<typeof createLiveRuns<E>>;

export function createLiveRuns<E>() {
    const runs = new Map<string, Map<string, Entry<E>>>();

    /**
     * Takes the agent's single run slot in the conversation; synchronous, so that two requests at once cannot both get
     * it. Another person's run is unknown to the caller.
     */
    function reserve({ conversationId, agent }: RunSlot, owner: string): LiveRun<E> {
        const ofConversation = runs.get(conversationId) ?? new Map<string, Entry<E>>();
        if ([...ofConversation.values()].some(running => running.owner !== owner)) throw new ChatError('unknown_conversation');
        if (ofConversation.has(agent)) throw new ChatError('reply_in_progress');
        const entry = createEntry<E>(owner);
        runs.set(conversationId, ofConversation.set(agent, entry));
        return entry;
    }

    /** Frees the slot, then ends the run for those who follow or stop it. */
    function release({ conversationId, agent }: RunSlot): void {
        const ofConversation = runs.get(conversationId);
        const entry = ofConversation?.get(agent);
        ofConversation?.delete(agent);
        if (ofConversation?.size === 0) runs.delete(conversationId);
        entry?.end();
    }

    /** The caller's run of the agent on the conversation; another person's is unknown to them. */
    function find({ conversationId, agent }: RunSlot, owner: string): LiveRun<E> | undefined {
        const entry = runs.get(conversationId)?.get(agent);
        if (entry && entry.owner !== owner) throw new ChatError('unknown_conversation');
        return entry;
    }

    /** Whether another agent is writing in the conversation. */
    const othersReply = ({ conversationId, agent }: RunSlot): boolean => [...(runs.get(conversationId)?.keys() ?? [])].some(other => other !== agent);

    /** Resolves once the run has ended and its reply is saved. */
    async function stop(slot: RunSlot, owner: string): Promise<void> {
        find(slot, owner);
        const entry = runs.get(slot.conversationId)?.get(slot.agent);
        if (!entry) return;
        entry.abort();
        await entry.ended;
    }

    return { reserve, release, find, othersReply, stop };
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
