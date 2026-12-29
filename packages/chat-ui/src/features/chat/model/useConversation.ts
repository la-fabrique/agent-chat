// Conversation in progress: its agents, a message to the agents it names or the answer to an agent's question and the
// stream of each reply, a new reply of an agent to the last message, reopening a conversation from what the chat
// keeps. Each agent named gets the message in a run of its own, sent in the order Marie named them.
import { useCallback, useRef, useState } from 'react';
import { api } from '../../../shared/api/client.ts';
import { answerQuestion, followReply, openConversation, runAgent, type StreamEnd, type StreamOptions } from '../../../shared/api/events.ts';
import type { AgentChoice, ConversationSummary, OutgoingFile } from '../../../shared/api/types.ts';
import {
    addAnswer,
    addQuestion,
    type Conversation,
    dropQuestion,
    forgetLastReplies,
    fromHistory,
    hasWritten,
    lastQuestion,
    newConversation,
    withSaved
} from './conversation.ts';
import { withChosen, withJoined, withRefused } from './joining-agents.ts';
import { messageOf, useReplies } from './useReplies.ts';

/** Message no agent received: Marie can send it again to the same agents. */
export type Unsent = { to: string[]; text: string };

export type ConversationCallbacks = {
    /** The conversation has just entered Marie's list, at the first reply to her first message. */
    onCreated: (conversationId: string) => void;
    /** A reply has ended: the list of conversations may have changed. */
    onSaved: () => void;
};

const chosen = ({ agent, name }: AgentChoice) => ({ agent, name });

export function useConversation({ onCreated, onSaved }: ConversationCallbacks) {
    const [conversation, setConversation] = useState<Conversation>(newConversation);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string>();
    const [unsent, setUnsent] = useState<Unsent>();
    /** Marie's messages whose replies have not all ended. */
    const [awaiting, setAwaiting] = useState<string[]>([]);
    // Last known state, read by the asynchronous actions without waiting for the next render.
    const current = useRef<Conversation>(conversation);
    // Agent the new conversation shown was started with: started again with it, it is not greeted twice.
    const startedWith = useRef<AgentChoice | undefined>(undefined);
    // Agents the chat already holds for the conversation shown: an agent joins before its first run.
    const joined = useRef(new Set<string>());

    const update = useCallback((change: (c: Conversation) => Conversation) => {
        current.current = change(current.current);
        setConversation(current.current);
    }, []);

    const replies = useReplies({ current, update, onCreated, onSaved, onError: setError });
    const { begin, follow, leaveAll } = replies;
    // Read when a new conversation starts, without starting it again each time a reply begins or ends.
    const writing = useRef(replies.writing);
    writing.current = replies.writing;

    /** The conversation as the chat keeps it, when it can be read. */
    const showSaved = useCallback(async () => {
        const id = current.current.id;
        const saved = id ? await api.messages(id).catch(() => undefined) : undefined;
        if (saved) update(c => withSaved(c, saved));
    }, [update]);

    /** These agents join the conversation, on the chat's side too, with the ones a failed greeting left out of it. */
    const join = useCallback(
        async (joining: string[]) => {
            update(c => withJoined(c, joining));
            const shown = current.current;
            const isShown = () => current.current.threadId === shown.threadId;
            try {
                for (const { agent } of shown.agents) {
                    if (joined.current.has(agent)) continue;
                    await api.addAgent(shown.threadId, agent);
                    if (isShown()) joined.current.add(agent);
                }
            } catch (e) {
                if (isShown()) update(c => withRefused(c, joined.current));
                throw e;
            }
        },
        [update]
    );

    /** Follows a run of the agent; resolves once the chat took the request, with `ended` for the end of the reply. */
    const runFor = useCallback(
        async (agent: string, open: (options: StreamOptions) => Promise<StreamEnd>): Promise<{ ended: Promise<boolean> }> => {
            const following = begin(agent);
            let taken = () => {};
            const opened = new Promise<void>(resolve => {
                taken = resolve;
            });
            const followed = follow(following, options => open({ ...options, onOpen: taken })).finally(taken);
            // A refusal is read by the caller, from `ended`.
            followed.catch(() => undefined);
            await opened;
            return { ended: followed };
        },
        [begin, follow]
    );

    /**
     * Greets Marie when the agent speaks first; true unless the greeting was refused or failed. A failed greeting may
     * leave the chat without the conversation, when no one wrote in it: its agents join it again before the next run.
     */
    const greet = useCallback(
        async (agent: AgentChoice): Promise<boolean> => {
            if (!agent.speaksFirst) return true;
            const { threadId } = current.current;
            let greeted = false;
            try {
                await join([agent.agent]);
                await (await runFor(agent.agent, options => openConversation(agent.agent, threadId, options))).ended;
                greeted = current.current.failures[agent.agent] === undefined;
            } catch (e) {
                setError(messageOf(e));
            }
            if (!greeted && current.current.threadId === threadId) joined.current.clear();
            return greeted;
        },
        [join, runFor]
    );

    /**
     * Refused by every agent named, the message leaves the conversation and Marie can send it again. Its files are
     * read again from the chat once the replies end, so that Marie can open them.
     */
    const send = useCallback(
        async (to: string[], text: string, files: OutgoingFile[] = []) => {
            // Without an agent the message would show as sent and reach no one.
            if (!to.length) return;
            const question = { id: crypto.randomUUID(), text, files };
            const shown = files.map(({ name, mimeType, size }) => ({ id: crypto.randomUUID(), name, mimeType, size }));
            setError(undefined);
            setUnsent(undefined);
            setAwaiting(ids => [...ids, question.id]);
            update(c => addQuestion(c, { ...question, to, files: shown }));
            const refusals: unknown[] = [];
            try {
                await join(to);
                // Chosen and not written to, an agent is offered again as one to add.
                update(c => ({ ...c, chosen: [] }));
                const threadId = current.current.threadId;
                const followed: Promise<boolean>[] = [];
                for (const agent of to) followed.push((await runFor(agent, options => runAgent(agent, threadId, question, options))).ended);
                for (const result of await Promise.allSettled(followed)) if (result.status === 'rejected') refusals.push(result.reason);
            } catch (e) {
                refusals.push(e);
            }
            if (refusals.length) setError(messageOf(refusals[0]));
            if (refusals.length && refusals.length >= to.length) {
                update(c => dropQuestion(c, question.id));
                setUnsent({ to, text });
            } else if (files.length || refusals.length) await showSaved();
            setAwaiting(ids => ids.filter(id => id !== question.id));
        },
        [join, runFor, showSaved, update]
    );

    /**
     * Refused or failed, the conversation is shown again as the chat keeps it: an agent that never got the answer
     * leaves the question waiting.
     */
    const answer = useCallback(
        async (agent: string, questionId: string, choice: string) => {
            setError(undefined);
            update(c => addAnswer(c, questionId, choice));
            try {
                await (await runFor(agent, options => answerQuestion(agent, current.current.threadId, { questionId, choice }, options))).ended;
                if (current.current.failures[agent] !== undefined) await showSaved();
            } catch (e) {
                setError(messageOf(e));
                await showSaved();
            }
        },
        [runFor, showSaved, update]
    );

    /**
     * The last message again to this agent, under its own identifier: the chat replaces what the agent wrote after
     * it. Refused, the replies the chat kept are shown again.
     */
    const regenerate = useCallback(
        async (agent: string) => {
            const question = lastQuestion(current.current);
            if (!question) return;
            setError(undefined);
            update(c => forgetLastReplies(c, agent));
            try {
                // The chat sends the agent the files it keeps for that message.
                await (await runFor(agent, options => runAgent(agent, current.current.threadId, { id: question.id, text: question.text }, options))).ended;
            } catch (e) {
                setError(messageOf(e));
                await showSaved();
            }
        },
        [runFor, showSaved, update]
    );

    const show = useCallback(
        (shown: Conversation, held: string[] = []) => {
            leaveAll();
            joined.current = new Set(held);
            setError(undefined);
            setUnsent(undefined);
            update(() => shown);
        },
        [leaveAll, update]
    );

    /** Reopens a conversation from what the chat keeps; the replies still being written are followed again. */
    const reopen = useCallback(
        async (conversationId: string): Promise<ConversationSummary | undefined> => {
            show(fromHistory(conversationId, { title: '', agents: [] }, []));
            startedWith.current = undefined;
            setLoading(true);
            const isShown = () => current.current.threadId === conversationId;
            try {
                const [summary, messages] = await Promise.all([api.conversation(conversationId), api.messages(conversationId)]);
                if (!isShown()) return undefined;
                show(
                    fromHistory(conversationId, summary, messages),
                    summary.agents.map(a => a.agent)
                );
                for (const { agent } of summary.agents)
                    void follow(begin(agent, false), options => followReply(agent, conversationId, options)).catch((e: unknown) => setError(messageOf(e)));
                return summary;
            } catch (e) {
                if (isShown()) setError(messageOf(e));
                return undefined;
            } finally {
                if (isShown()) setLoading(false);
            }
        },
        [begin, follow, show]
    );

    /** New title of the conversation shown, renamed from the page or from the list. */
    const retitle = useCallback((title: string) => update(c => ({ ...c, title })), [update]);

    const reset = useCallback(() => {
        setLoading(false);
        startedWith.current = undefined;
        show(newConversation());
    }, [show]);

    /** A new conversation with the agent chosen: an agent that speaks first greets Marie before she writes. */
    const start = useCallback(
        async (agent: AgentChoice) => {
            if (startedWith.current === agent) return;
            // A greeting Marie left for another agent is stopped: the agent's run would go on without anyone.
            const left = current.current;
            if (left.id && !left.listed) for (const greeting of writing.current) void api.stop(left.threadId, greeting).catch(() => undefined);
            setLoading(false);
            show(newConversation([chosen(agent)]));
            startedWith.current = agent;
            // A greeting that failed is tried again when the agent is started with once more.
            if (!(await greet(agent)) && startedWith.current === agent) startedWith.current = undefined;
        },
        [greet, show]
    );

    /** Marie chooses another agent; before she wrote, an agent that speaks first joins at once and greets her. */
    const chooseAgent = useCallback(
        async (agent: AgentChoice) => {
            setError(undefined);
            update(c => withChosen(c, agent));
            if (!hasWritten(current.current)) await greet(agent);
        },
        [greet, update]
    );

    const { streaming, stop } = replies;
    return {
        conversation,
        writing: replies.writing,
        awaiting,
        streaming,
        loading,
        error,
        unsent,
        start,
        chooseAgent,
        send,
        answer,
        regenerate,
        stop,
        reopen,
        retitle,
        reset
    };
}
