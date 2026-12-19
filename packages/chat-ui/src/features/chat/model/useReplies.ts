// Replies followed in the conversation shown, one stream per agent writing: each is followed to its end, followed
// again after a cut on the browser's side, and stopped on its own. A stream a more recent action replaces is left, its
// events ignored.
import i18n from 'i18next';
import { type RefObject, useCallback, useRef, useState } from 'react';
import { api } from '../../../shared/api/client.ts';
import { followReply, type StreamEnd, type StreamOptions } from '../../../shared/api/events.ts';
import type { RunEvent } from '../../../shared/api/types.ts';
import { applyEvent, asksPerson, type Conversation, conversationEventOf, endsRun, withSaved } from './conversation.ts';

/** Successive follows of a cut stream before giving up. */
const MAX_RESUMES = 3;
const RESUME_DELAY_MS = 500;

/** Key of the stream of a message that names no agent. */
const NO_AGENT = '';

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * A stream being followed. `shown`: a reply is known to be written, at once for a run Marie started, at its first
 * event for a reply looked for when reopening; `stopped` once Marie stopped it, so that its closing is not taken for
 * a cut.
 */
export type Following = { agent?: string; controller: AbortController; shown: boolean; stopped: boolean };

export type RepliesOptions = {
    /** Last known state, read by the asynchronous actions without waiting for the next render. */
    current: RefObject<Conversation>;
    update: (change: (c: Conversation) => Conversation) => void;
    /** The conversation has just entered Marie's list, at the first reply to her first message. */
    onCreated: (conversationId: string) => void;
    /** A reply has ended: the list of conversations may have changed. */
    onSaved: () => void;
    onError: (message: string) => void;
};

export function useReplies({ current, update, onCreated, onSaved, onError }: RepliesOptions) {
    /** Agents whose reply is being written, in the order their streams started. */
    const [writing, setWriting] = useState<string[]>([]);
    const [streaming, setStreaming] = useState(false);
    const active = useRef(new Map<string, Following>());

    const refresh = useCallback(() => {
        const shown = [...active.current.values()].filter(f => f.shown);
        setStreaming(shown.length > 0);
        setWriting(shown.flatMap(f => (f.agent === undefined ? [] : [f.agent])));
    }, []);

    /** Takes the place of the stream followed for this agent, if any. */
    const begin = useCallback(
        (agent: string | undefined, shown = true): Following => {
            const key = agent ?? NO_AGENT;
            active.current.get(key)?.controller.abort();
            const following = { agent, controller: new AbortController(), shown, stopped: false };
            active.current.set(key, following);
            refresh();
            return following;
        },
        [refresh]
    );

    const leaveAll = useCallback(() => {
        for (const following of active.current.values()) following.controller.abort();
        active.current.clear();
        refresh();
    }, [refresh]);

    const owns = useCallback((following: Following) => active.current.get(following.agent ?? NO_AGENT) === following, []);

    /** Follows a reply to its end, following it again while the stream is cut; true once at least one event came. */
    const follow = useCallback(
        async (following: Following, open: (options: StreamOptions) => Promise<StreamEnd>): Promise<boolean> => {
            const { agent } = following;
            let received = false;
            let ended = false;
            let asked = false;
            const onEvent = (event: RunEvent) => {
                if (!owns(following)) return;
                received = true;
                if (!following.shown) {
                    following.shown = true;
                    refresh();
                }
                ended ||= endsRun(event);
                asked ||= asksPerson(event);
                const wasListed = current.current.listed;
                update(c => applyEvent(c, event, agent));
                const saved = conversationEventOf(event);
                if (saved?.listed && !wasListed) onCreated(saved.conversationId);
            };
            const options = { onEvent, signal: following.controller.signal };
            const unfinished = (end: StreamEnd) => owns(following) && !ended && !following.stopped && end !== 'none' && agent !== undefined;
            try {
                let end = await open(options);
                let resumed = false;
                for (let attempt = 1; unfinished(end) && agent !== undefined; attempt++) {
                    if (attempt > MAX_RESUMES) throw new Error(i18n.t('chat.streamLost'));
                    await wait(RESUME_DELAY_MS);
                    if (owns(following)) end = await followReply(agent, current.current.threadId, options);
                    resumed = true;
                }
                // The run ended between the cut and its follow: the chat kept its reply. A question is shown as the
                // chat kept it, with its choices.
                const id = current.current.id;
                if (((resumed && end === 'none') || asked) && id && owns(following)) {
                    const saved = await api.messages(id);
                    if (owns(following)) update(c => withSaved(c, saved));
                }
            } catch (e) {
                if (!isAbort(e) && owns(following)) {
                    if (!received) throw e;
                    onError(messageOf(e));
                }
            } finally {
                if (owns(following)) {
                    active.current.delete(agent ?? NO_AGENT);
                    refresh();
                    if (received) onSaved();
                }
            }
            return received;
        },
        [current, onCreated, onError, onSaved, owns, refresh, update]
    );

    /** Resolves once the agent's reply is stopped, or every reply when none is named; what was written stays shown. */
    const stop = useCallback(
        async (agent?: string) => {
            const followed = [...active.current.values()].filter(f => f.agent !== undefined && (agent === undefined || f.agent === agent));
            await Promise.all(
                followed.map(async following => {
                    following.stopped = true;
                    if (following.agent !== undefined) await api.stop(current.current.threadId, following.agent);
                })
            ).catch((e: unknown) => onError(messageOf(e)));
        },
        [current, onError]
    );

    return { writing, streaming, begin, follow, leaveAll, stop };
}
