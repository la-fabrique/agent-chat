// Conversation in progress: a message or the answer to the agent's question and the stream of its reply, a new reply
// to the last message, following the
// reply again after a cut on the browser's side, stopping it, reopening a conversation from what the chat keeps. One
// stream followed at a time: the one a more recent action replaces is left, its events ignored.
import i18n from 'i18next';
import { useCallback, useRef, useState } from 'react';
import { ApiError, api } from '../../../shared/api/client.ts';
import { answerQuestion, followReply, openConversation, runAgent, type StreamEnd, type StreamOptions } from '../../../shared/api/events.ts';
import type { AgentChoice, ConversationSummary, OutgoingFile, RunEvent } from '../../../shared/api/types.ts';
import {
    addAnswer,
    addQuestion,
    applyEvent,
    asksPerson,
    type Conversation,
    conversationEventOf,
    dropQuestion,
    endsRun,
    forgetLastReplies,
    fromHistory,
    lastQuestion,
    newConversation,
    withSaved
} from './conversation.ts';

/** Successive follows of a cut stream before giving up. */
const MAX_RESUMES = 3;
const RESUME_DELAY_MS = 500;

/** Message refused before the agent received it: Marie can send it again. */
export type Unsent = { agent: string; text: string };

const messageOf = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : String(e));
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export type ConversationCallbacks = {
    /** The conversation has just entered Marie's list, at the first reply to her first message. */
    onCreated: (conversationId: string) => void;
    /** A reply has ended: the list of conversations may have changed. */
    onSaved: () => void;
};

/** A stream being followed; `stopped` once Marie stopped it, so that its closing is not taken for a cut. */
type Following = { controller: AbortController; stopped: boolean };

export function useConversation({ onCreated, onSaved }: ConversationCallbacks) {
    const [conversation, setConversation] = useState<Conversation>(newConversation);
    const [streaming, setStreaming] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string>();
    const [unsent, setUnsent] = useState<Unsent>();
    // Last known state, read by the asynchronous actions without waiting for the next render.
    const current = useRef<Conversation>(conversation);
    const active = useRef<Following | undefined>(undefined);
    // Agent the new conversation shown was started with: started again with it, it is not greeted twice.
    const startedWith = useRef<AgentChoice | undefined>(undefined);

    const update = useCallback((change: (c: Conversation) => Conversation) => {
        current.current = change(current.current);
        setConversation(current.current);
    }, []);

    /** The conversation as the chat keeps it, when it can be read. */
    const showSaved = useCallback(async () => {
        const id = current.current.id;
        const saved = id ? await api.messages(id).catch(() => undefined) : undefined;
        if (saved) update(c => withSaved(c, saved));
    }, [update]);

    const takeOver = useCallback((): Following => {
        active.current?.controller.abort();
        const following = { controller: new AbortController(), stopped: false };
        active.current = following;
        return following;
    }, []);

    const owns = useCallback((following: Following) => active.current === following && !following.controller.signal.aborted, []);

    /** Follows a reply to its end, following it again while the stream is cut; true once at least one event came. */
    const follow = useCallback(
        async (following: Following, open: (options: StreamOptions) => Promise<StreamEnd>): Promise<boolean> => {
            let received = false;
            let ended = false;
            let asked = false;
            const onEvent = (event: RunEvent) => {
                if (!owns(following)) return;
                received = true;
                setStreaming(true);
                ended ||= endsRun(event);
                asked ||= asksPerson(event);
                const wasListed = current.current.listed;
                update(c => applyEvent(c, event));
                const saved = conversationEventOf(event);
                if (saved?.listed && !wasListed) onCreated(saved.conversationId);
            };
            const options = { onEvent, signal: following.controller.signal };
            const unfinished = (end: StreamEnd) => owns(following) && !ended && !following.stopped && end !== 'none';
            try {
                let end = await open(options);
                let resumed = false;
                for (let attempt = 1; unfinished(end); attempt++) {
                    if (attempt > MAX_RESUMES) throw new Error(i18n.t('chat.streamLost'));
                    await wait(RESUME_DELAY_MS);
                    if (owns(following)) end = await followReply(current.current.threadId, options);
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
                    setError(messageOf(e));
                }
            } finally {
                if (owns(following)) {
                    active.current = undefined;
                    setStreaming(false);
                    if (received) onSaved();
                }
            }
            return received;
        },
        [onCreated, onSaved, owns, update]
    );

    /** Asks the agent to reply, once `prepare` has written what Marie sent: a message or an answer. */
    const run = useCallback(
        async (prepare: (c: Conversation) => Conversation, open: (options: StreamOptions) => Promise<StreamEnd>) => {
            const following = takeOver();
            setError(undefined);
            setUnsent(undefined);
            setStreaming(true);
            update(prepare);
            await follow(following, open);
        },
        [follow, takeOver, update]
    );

    const ask = useCallback(
        (agent: string, question: { id: string; text: string; files?: OutgoingFile[] }, prepare: (c: Conversation) => Conversation) =>
            run(prepare, options => runAgent(agent, current.current.threadId, question, options)),
        [run]
    );

    /**
     * Refused or failed, the conversation is shown again as the chat keeps it: an agent that never got the answer
     * leaves the question waiting.
     */
    const answer = useCallback(
        async (agent: string, questionId: string, choice: string) => {
            try {
                await run(
                    c => addAnswer(c, questionId, choice),
                    options => answerQuestion(agent, current.current.threadId, { questionId, choice }, options)
                );
                if (current.current.failure) await showSaved();
            } catch (e) {
                setError(messageOf(e));
                await showSaved();
            }
        },
        [run, showSaved]
    );

    /**
     * Refused before the agent received it, the message leaves the conversation and Marie can send it again. Its files
     * are read again from the chat once the reply ends, so that Marie can open them.
     */
    const send = useCallback(
        async (agent: string, text: string, files: OutgoingFile[] = []) => {
            const question = { id: crypto.randomUUID(), text, files };
            const shown = files.map(({ name, mimeType, size }) => ({ id: crypto.randomUUID(), name, mimeType, size }));
            try {
                await ask(agent, question, c => addQuestion(c, { ...question, files: shown }));
                if (files.length && !active.current) await showSaved();
            } catch (e) {
                setError(messageOf(e));
                update(c => dropQuestion(c, question.id));
                setUnsent({ agent, text });
            }
        },
        [ask, showSaved, update]
    );

    /**
     * The last message again, under its own identifier: the chat replaces the replies that followed it. Refused, the
     * replies the chat kept are shown again.
     */
    const regenerate = useCallback(
        async (agent: string) => {
            const question = lastQuestion(current.current);
            if (!question) return;
            try {
                // The chat sends the agent the files it keeps for that message.
                await ask(agent, { id: question.id, text: question.text }, forgetLastReplies);
            } catch (e) {
                setError(messageOf(e));
                await showSaved();
            }
        },
        [ask, showSaved]
    );

    /** Resolves once the reply is stopped; what the agent had written stays shown. */
    const stop = useCallback(async () => {
        const following = active.current;
        if (!following) return;
        following.stopped = true;
        setError(undefined);
        try {
            await api.stop(current.current.threadId);
        } catch (e) {
            setError(messageOf(e));
        }
    }, []);

    /** Reopens a conversation from what the chat keeps; a reply still being written is followed again. */
    const reopen = useCallback(
        async (conversationId: string): Promise<ConversationSummary | undefined> => {
            const following = takeOver();
            setStreaming(false);
            setError(undefined);
            setUnsent(undefined);
            setLoading(true);
            update(() => fromHistory(conversationId, '', []));
            try {
                const [summary, messages] = await Promise.all([api.conversation(conversationId), api.messages(conversationId)]);
                if (!owns(following)) return undefined;
                update(() => fromHistory(conversationId, summary.title, messages));
                setLoading(false);
                void follow(following, options => followReply(conversationId, options)).catch((e: unknown) => setError(messageOf(e)));
                return summary;
            } catch (e) {
                if (owns(following)) setError(messageOf(e));
                return undefined;
            } finally {
                if (owns(following)) setLoading(false);
            }
        },
        [follow, owns, takeOver, update]
    );

    /** New title of the conversation shown, renamed from the page or from the list. */
    const retitle = useCallback((title: string) => update(c => ({ ...c, title })), [update]);

    const reset = useCallback(() => {
        active.current?.controller.abort();
        active.current = undefined;
        setStreaming(false);
        setLoading(false);
        setError(undefined);
        setUnsent(undefined);
        startedWith.current = undefined;
        update(newConversation);
    }, [update]);

    /** A new conversation with the agent chosen: an agent that speaks first greets Marie before she writes. */
    const start = useCallback(
        async (agent: AgentChoice) => {
            if (startedWith.current === agent) return;
            // A greeting Marie left for another agent is stopped: the agent's run would go on without anyone.
            const left = current.current;
            if (active.current && left.id && !left.listed) void api.stop(left.threadId).catch(() => undefined);
            reset();
            startedWith.current = agent;
            if (!agent.speaksFirst) return;
            let refused = false;
            try {
                await run(
                    c => c,
                    options => openConversation(agent.agent, current.current.threadId, options)
                );
            } catch (e) {
                setError(messageOf(e));
                refused = true;
            }
            // A greeting that failed is tried again when the agent is started with once more.
            if (refused || current.current.failure) startedWith.current = undefined;
        },
        [reset, run]
    );

    return { conversation, streaming, loading, error, unsent, start, send, answer, regenerate, stop, reopen, retitle, reset };
}
