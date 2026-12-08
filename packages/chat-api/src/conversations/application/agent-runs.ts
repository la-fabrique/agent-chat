// Chatting with an agent over AG-UI, relayed by the chat. The web app's thread is the conversation of the list; the
// agent gets a thread of its own, known only to the chat, and the messages the chat keeps, never those the browser
// sends. The run goes on without the browser: its reply is saved as it is written, and only a stop ends it early.
// A run starts with the person's message, or with their answer to the question the agent asked in an earlier run.
// Nothing is saved before the agent starts the run: an agent that cannot be reached leaves no conversation behind.
// An answer is the exception: it is recorded before the agent gets it, so that it is given once, and taken back if
// the agent never starts the run. A greeting that fails is taken back too: the person is greeted again in a new
// conversation, never left with an opening message the agent did not answer.
// Every run checks that the agent is still in the catalog: suspended or removed, it is not reached.
// A run without any message opens a new conversation with an agent that speaks first: the chat sends it the opening
// message the agent declares, which the person never sees.
import {
    type AgUiClient,
    type AskCalls,
    type AskedQuestion,
    answerOf,
    askedQuestion,
    customEvent,
    fromThread,
    isAbortError,
    isOpening,
    isRunError,
    isRunFinished,
    isRunStarted,
    isTextMessageEnd,
    lastUserMessage,
    NO_ANSWER,
    questionMessages,
    type RunEvent,
    type RunInput,
    type RunMessage,
    runError,
    startedCall,
    textDelta,
    toolCallEvent,
    toThread,
    withChatTools
} from '../../ag-ui-client/index.ts';
import type { AgentCatalog, CatalogAgent } from '../../agent-catalog/index.ts';
import { ChatError } from '../../shared/errors.ts';
import type { Language } from '../../shared/language.ts';
import { failUnfinished, finishUnfinished, followAction, type RunActions } from '../domain/action.ts';
import { type Conversation, isConversationId, isOwnedBy, shownTitle, titleOf } from '../domain/conversation.ts';
import {
    type ActionMessage,
    addToReply,
    answerTurn,
    breakReplies,
    type ChatMessage,
    forAgent,
    isWaiting,
    newReplies,
    openingTurn,
    type QuestionMessage,
    repliesOf,
    type Turn,
    turnOf
} from '../domain/message.ts';
import { createLiveRuns, type LiveRun } from './live-runs.ts';
import type { Clock, ConversationStore, IdGenerator, MessageStore, TokenSource } from './ports.ts';

type CallerLike = { person: { username: string } };

/** `language`: the one the person's browser prefers, among those the chat speaks. */
export type RunRequest = { agent: string; input: RunInput; language: Language };

/** The run as it reaches the agent: the web app's thread, the agent's own one, and the person's message or answer. */
type Run = { owner: string; entry: CatalogAgent; threadId: string; agentThreadId: string; turn: Turn };

/** The reply is saved at most this often while it is written, and always when a message or the run ends. */
const SAVE_INTERVAL_MS = 1000;

export type AgentRuns<S extends CallerLike> = ReturnType<typeof createAgentRuns<S>>;

export function createAgentRuns<S extends CallerLike>(deps: {
    agUi: AgUiClient;
    catalog: AgentCatalog;
    store: ConversationStore;
    messages: MessageStore;
    tokens: TokenSource;
    clock: Clock;
    ids: IdGenerator;
}) {
    const { agUi, catalog, store, messages, tokens, clock, ids } = deps;
    const live = createLiveRuns<RunEvent>();

    /** Another person's conversation, or one held by another agent, is unknown to the caller. */
    async function known(owner: string, threadId: string, agent: string): Promise<Conversation | undefined> {
        const conversation = await store.find(threadId);
        if (!conversation) return undefined;
        if (!isOwnedBy(conversation, owner) || conversation.agent !== agent) throw new ChatError('unknown_conversation');
        return conversation;
    }

    /** Starts the run and follows it; the events go on whether this connection stays or not. */
    async function run(caller: S, request: RunRequest): Promise<AsyncGenerator<RunEvent>> {
        const { threadId } = request.input;
        if (!isConversationId(threadId)) throw new ChatError('invalid_run');
        const owner = caller.person.username;
        const current = live.reserve(threadId, owner);
        let answered: Run | undefined;
        try {
            const [conversation, entry] = await Promise.all([known(owner, threadId, request.agent), catalog.find(request.agent)]);
            const turn = isOpening(request.input)
                ? openingFor(conversation, entry, request.language, ids.next())
                : turnFor(conversation ? await messages.list(conversation.id) : [], request.input, ids.next());
            const agentThreadId = conversation?.contextId ?? ids.next();
            const sent: Run = { owner, entry, threadId, agentThreadId, turn };
            if (turn.kind === 'answer') {
                await messages.saveAnswer(threadId, turn.questionId, turn.choice);
                answered = sent;
            }
            const input = withChatTools(toThread(request.input, agentThreadId, toAgentMessages(turn.history)));
            const events = await agUi.run(entry.agUiUrl, input, () => tokens.agentToken(entry), current.signal);
            void relay(sent, events, current);
        } catch (e) {
            if (answered) await withdraw(answered).catch(() => undefined);
            live.release(threadId);
            throw e;
        }
        return current.follow();
    }

    /** Reads the agent's run to its end, whoever follows it, saving the conversation and the reply on the way. */
    async function relay(sent: Run, events: AsyncIterable<RunEvent>, current: LiveRun<RunEvent>): Promise<void> {
        const replies = newReplies();
        const calls: AskCalls = new Map();
        const actions: RunActions = new Map();
        let conversationId: string | undefined;
        let savedAt = 0;
        let failed = false;
        let finished = false;
        const save = async () => {
            if (!conversationId) return;
            for (const reply of repliesOf(replies)) await messages.saveReply(conversationId, reply);
            savedAt = clock.now().getTime();
        };
        // The text written before an action or a question is saved first, so that it keeps its place before it.
        const breakText = async (toolCallId: string) => {
            await save();
            breakReplies(replies, toolCallId);
        };
        const follow = async (event: RunEvent) => {
            const step = toolCallEvent(event);
            if (!step || !conversationId) return;
            const changed = followAction(actions, step, () => ids.next());
            if (changed && step.kind !== 'input') await messages.saveAction(conversationId, changed);
        };
        try {
            for await (const event of events) {
                // Stopped, the agent's client ends the stream on an error of its own: the reply did not fail.
                if (current.signal.aborted && isAbortError(event)) break;
                current.push(fromThread(event, sent.threadId));
                if (!conversationId && isRunStarted(event)) {
                    const conversation = await record(sent);
                    conversationId = conversation.id;
                    current.push(customEvent('conversation', { conversationId, title: shownTitle(conversation), listed: conversation.listed }));
                }
                const text = textDelta(event);
                if (text) addToReply(replies, text.messageId, text.delta);
                if (isTextMessageEnd(event) || (text && clock.now().getTime() - savedAt >= SAVE_INTERVAL_MS)) await save();
                const call = startedCall(event);
                if (call) await breakText(call);
                const asked = askedQuestion(calls, event);
                if (asked && conversationId) {
                    await save();
                    await messages.saveQuestion(conversationId, questionOf(ids.next(), asked));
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
            if (!conversationId || (failed && isOpeningTurn(sent.turn))) await withdraw(sent).catch(() => undefined);
            await save().catch((e: unknown) => current.push(runError(...failureOf(e))));
            const ended = failed ? failUnfinished(actions) : finished ? finishUnfinished(actions) : [];
            if (conversationId) await saveActions(conversationId, ended).catch((e: unknown) => current.push(runError(...failureOf(e))));
            live.release(sent.threadId);
        }
    }

    /**
     * A conversation keeps its title: the person's first message or answer gives it, and lists the conversation. An
     * answer to a question the agent asked in its greeting is the person's first word.
     */
    async function record({ owner, entry, threadId, agentThreadId, turn }: Run): Promise<Conversation> {
        const now = clock.now();
        const written = !isOpeningTurn(turn);
        const conversation = await store.record({
            id: threadId,
            owner,
            agent: entry.agent,
            agentName: entry.name,
            contextId: agentThreadId,
            title: turn.kind === 'answer' ? titleOf(turn.choice) : written ? titleOf(turn.message.text) : '',
            createdAt: now,
            updatedAt: now,
            archived: false,
            listed: written
        });
        if (turn.kind === 'message') await messages.startTurn(conversation.id, turn.message);
        return conversation;
    }

    async function saveActions(conversationId: string, actions: ActionMessage[]): Promise<void> {
        for (const action of actions) await messages.saveAction(conversationId, action);
    }

    /**
     * Takes back what the run recorded: the answer the agent never got leaves the question waiting again; a greeting
     * that failed leaves no conversation.
     */
    async function withdraw({ threadId, turn }: Run): Promise<void> {
        if (turn.kind === 'answer') await messages.withdrawAnswer(threadId, turn.questionId);
        else if (isOpeningTurn(turn)) await store.remove(threadId);
    }

    /** The run in progress, from its start; undefined when the conversation has none. */
    async function follow(caller: S, conversationId: string): Promise<AsyncGenerator<RunEvent> | undefined> {
        const owner = caller.person.username;
        const current = live.find(conversationId, owner);
        if (current) return current.follow();
        await ownConversation(owner, conversationId);
        return undefined;
    }

    /** Ends the run in progress, once what the agent wrote is saved. */
    async function stop(caller: S, conversationId: string): Promise<void> {
        const owner = caller.person.username;
        if (live.find(conversationId, owner)) return live.stop(conversationId, owner);
        await ownConversation(owner, conversationId);
    }

    async function ownConversation(owner: string, conversationId: string): Promise<void> {
        if (!isConversationId(conversationId) || !isOwnedBy(await store.find(conversationId), owner)) throw new ChatError('unknown_conversation');
    }

    return { run, follow, stop };
}

/** The web app's last message says what starts the run: an answer to a question, or the person's message. */
function turnFor(stored: ChatMessage[], input: RunInput, resentId: string): Turn {
    const answer = answerOf(input);
    if (answer) return answerTurn(stored, answer);
    const sent = lastUserMessage(input);
    if (!sent) throw new ChatError('invalid_run');
    return turnOf(stored, sent, resentId);
}

const isOpeningTurn = (turn: Turn): boolean => turn.kind === 'message' && turn.message.opening === true;

/** Only a conversation that does not exist yet opens, and only with an agent that speaks first. */
function openingFor(conversation: Conversation | undefined, entry: CatalogAgent, language: Language, id: string): Turn {
    if (conversation || !entry.openingMessage) throw new ChatError('invalid_run');
    return openingTurn(entry.openingMessage, language, id);
}

/** A question the person left for a new message gets a result all the same: no call stays without one. */
function toAgentMessages(history: ChatMessage[]): RunMessage[] {
    const kept = forAgent(history);
    return kept.flatMap((m, index) =>
        m.question
            ? questionMessages(
                  m.id,
                  { toolCallId: m.question.toolCallId, question: m.text, choices: m.question.choices },
                  m.question.answer ?? (isWaiting(kept, index) ? undefined : NO_ANSWER)
              )
            : [{ id: m.id, role: m.role, content: m.text }]
    );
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
