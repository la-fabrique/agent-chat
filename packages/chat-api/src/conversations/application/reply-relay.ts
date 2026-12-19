// What a run writes in the conversation while the agent replies. The run goes on without the browser: its reply is
// saved as it is written, under the agent that writes it, and only a stop ends it early. Nothing is saved before the
// agent starts the run: an agent that cannot be reached leaves no message behind. An answer is the exception: it is
// recorded before the agent gets it, so that it is given once, and taken back if the agent never starts the run. A
// greeting that fails is taken back too, with a conversation it leaves empty: the person is greeted again in a new
// one, never left with an opening message the agent did not answer.
import {
    type AskCalls,
    type AskedQuestion,
    askedQuestion,
    customEvent,
    fromThread,
    isAbortError,
    isRunError,
    isRunFinished,
    isRunStarted,
    isTextMessageEnd,
    isTextMessageStart,
    type ReasoningEvent,
    type RunEvent,
    reasoningEvent,
    runError,
    startedCall,
    startedRun,
    textDelta,
    toolCallEvent
} from '../../ag-ui-client/index.ts';
import { ChatError } from '../../shared/errors.ts';
import { failUnfinished, finishUnfinished, followAction, type RunActions } from '../domain/action.ts';
import { type Conversation, shownTitle, titleOf } from '../domain/conversation.ts';
import {
    type ActionMessage,
    addToReply,
    breakReplies,
    type ChatMessage,
    newReplies,
    ownedId,
    type QuestionMessage,
    type ReasoningMessage,
    repliesOf,
    type Turn,
    titleSource
} from '../domain/message.ts';
import { endReasoning, followReasoning, newRunReasoning } from '../domain/reasoning.ts';
import type { LiveRun, LiveRuns } from './live-runs.ts';
import type { Clock, ConversationStore, IdGenerator, MessageStore } from './ports.ts';
import { isOpeningTurn } from './turns.ts';

/** The run as the agent received it: the conversation, the agent, what started it and when it was asked. */
export type SentRun = { conversationId: string; agent: string; turn: Turn; askedAt: Date };

/** The reply is saved at most this often while it is written, and always when a message or the run ends. */
const SAVE_INTERVAL_MS = 1000;

/** The conversation as the web app shows it once a message is kept in it. */
export const conversationEvent = (conversation: Conversation): RunEvent =>
    customEvent('conversation', { conversationId: conversation.id, title: shownTitle(conversation), listed: conversation.listed });

export function createReplyRelay(deps: { store: ConversationStore; messages: MessageStore; clock: Clock; ids: IdGenerator; live: LiveRuns<RunEvent> }) {
    const { store, messages, clock, ids, live } = deps;

    /** Reads the agent's run to its end, whoever follows it, saving the conversation and the reply on the way. */
    async function relay(sent: SentRun, events: AsyncIterable<RunEvent>, current: LiveRun<RunEvent>): Promise<void> {
        const { conversationId, agent } = sent;
        const written = <M extends ChatMessage>(message: M): M => ({ ...message, agent });
        const thought = (message: ReasoningMessage): ReasoningMessage => written({ ...message, id: ownedId(agent, message.id) });
        const replies = newReplies();
        const calls: AskCalls = new Map();
        const actions: RunActions = new Map();
        const reasoning = newRunReasoning();
        let started = false;
        let savedAt = 0;
        let failed = false;
        let finished = false;
        const save = async () => {
            if (!started) return;
            for (const reply of repliesOf(replies, agent)) await messages.saveReply(conversationId, reply);
            for (const message of reasoning.messages.values()) await messages.saveReasoning(conversationId, thought(message));
            savedAt = clock.now().getTime();
        };
        // The text written before an action or a question is saved first, so that it keeps its place before it.
        const breakText = async (toolCallId: string) => {
            await save();
            breakReplies(replies, toolCallId);
        };
        const follow = async (event: RunEvent) => {
            const step = toolCallEvent(event);
            if (!step || !started) return;
            const changed = followAction(actions, step, () => ids.next());
            if (changed && step.kind !== 'input') await messages.saveAction(conversationId, written(changed));
        };
        // A reasoning is saved as soon as it appears, with the text before it, so that it keeps its place before what
        // comes after it.
        const think = async (step: ReasoningEvent) => {
            const followed = started ? followReasoning(reasoning, step) : undefined;
            if (!followed) return;
            if (followed.started) await breakText(followed.changed.id);
            else if (step.kind === 'end') await messages.saveReasoning(conversationId, thought(followed.changed));
        };
        const stopThinking = async () => {
            if (!started) return;
            for (const message of endReasoning(reasoning)) await messages.saveReasoning(conversationId, thought(message));
        };
        try {
            for await (const event of events) {
                // Stopped, the agent's client ends the stream on an error of its own: the reply did not fail.
                if (current.signal.aborted && isAbortError(event)) break;
                current.push(fromThread(event, conversationId));
                reasoning.runId = startedRun(event) ?? reasoning.runId;
                if (!started && isRunStarted(event)) {
                    current.push(conversationEvent(await record(sent)));
                    started = true;
                }
                const text = textDelta(event);
                const call = startedCall(event);
                if (text || call || isTextMessageStart(event)) await stopThinking();
                if (text) addToReply(replies, text.messageId, text.delta);
                const step = reasoningEvent(event);
                if (step) await think(step);
                if (isTextMessageEnd(event) || ((text || step?.kind === 'text') && clock.now().getTime() - savedAt >= SAVE_INTERVAL_MS)) await save();
                if (call) await breakText(call);
                const asked = askedQuestion(calls, event);
                if (asked && started) {
                    await save();
                    await messages.saveQuestion(conversationId, written(questionOf(ids.next(), asked)));
                }
                await follow(event);
                failed ||= isRunError(event);
                finished ||= isRunFinished(event);
            }
        } catch (e) {
            if (!current.signal.aborted) {
                failed = true;
                current.push(runError(...failureOf(e)));
            }
        } finally {
            const report = (e: unknown) => current.push(runError(...failureOf(e)));
            const greetingFailed = failed && isOpeningTurn(sent.turn);
            if (!started || greetingFailed) await withdraw(sent).catch(() => undefined);
            if (started && !greetingFailed) {
                await save().catch(report);
                const ended = failed ? failUnfinished(actions) : finished ? finishUnfinished(actions) : [];
                await saveEnded(conversationId, ended.map(written), endReasoning(reasoning).map(thought)).catch(report);
            }
            live.release(sent);
        }
    }

    /**
     * A conversation keeps its title: the person's first message or answer gives it, and lists the conversation. An
     * answer to a question an agent asked in its greeting is the person's first word.
     */
    async function record({ conversationId, agent, turn, askedAt }: SentRun): Promise<Conversation> {
        const fromPerson = !isOpeningTurn(turn);
        const title = turn.kind === 'answer' ? titleOf(turn.choice) : fromPerson ? titleOf(titleSource(turn.message)) : '';
        const conversation = await store.resume(conversationId, { title, listed: fromPerson, at: clock.now() });
        if (turn.kind === 'message') await messages.startTurn(conversationId, turn.message, turn.contents, fromPerson ? { agent, at: askedAt } : undefined);
        return conversation;
    }

    async function saveEnded(conversationId: string, actions: ActionMessage[], thoughts: ReasoningMessage[]): Promise<void> {
        for (const action of actions) await messages.saveAction(conversationId, action);
        for (const message of thoughts) await messages.saveReasoning(conversationId, message);
    }

    /**
     * Takes back what the run recorded: the answer the agent never got leaves the question waiting again; a greeting
     * that failed leaves nothing, nor does the conversation when no one wrote in it and no other agent greets.
     */
    async function withdraw(sent: SentRun): Promise<void> {
        const { conversationId, agent, turn } = sent;
        if (turn.kind === 'answer') return messages.withdrawAnswer(conversationId, turn.questionId);
        if (!isOpeningTurn(turn)) return;
        await messages.removeGreeting(conversationId, agent);
        const conversation = await store.find(conversationId);
        if (!conversation || conversation.listed || live.othersReply(sent)) return;
        if ((await messages.list(conversationId)).length === 0) await store.remove(conversationId);
    }

    return { relay, withdraw };
}

const questionOf = (id: string, asked: AskedQuestion): QuestionMessage => ({
    id,
    role: 'assistant',
    text: asked.question,
    question: { toolCallId: asked.toolCallId, choices: asked.choices }
});

function failureOf(e: unknown): [code: string, message: string] {
    const error = e instanceof ChatError ? e : new ChatError('agent_error');
    return [error.code, error.message];
}
