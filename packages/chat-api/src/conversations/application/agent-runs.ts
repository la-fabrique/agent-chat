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
    type AgentCredentials,
    type AgUiClient,
    type AskCalls,
    type AskedQuestion,
    askedQuestion,
    customEvent,
    fromThread,
    isAbortError,
    isOpening,
    isRunError,
    isRunFinished,
    isRunStarted,
    isTextMessageEnd,
    isTextMessageStart,
    type ReasoningEvent,
    type RunEvent,
    type RunInput,
    reasoningEvent,
    runError,
    startedCall,
    startedRun,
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
import type { FileContent } from '../domain/file.ts';
import {
    type ActionMessage,
    addToReply,
    breakReplies,
    newReplies,
    type QuestionMessage,
    type ReasoningMessage,
    repliesOf,
    type Turn
} from '../domain/message.ts';
import { endReasoning, followReasoning, newRunReasoning } from '../domain/reasoning.ts';
import { createLiveRuns, type LiveRun } from './live-runs.ts';
import type { Clock, ConversationStore, IdGenerator, MessageStore, TokenSource } from './ports.ts';
import { isOpeningTurn, openingFor, toAgentMessages, turnFor } from './turns.ts';

type CallerLike = { person: { username: string }; token: string };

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
            const [conversation, entry] = await Promise.all([known(owner, threadId, request.agent), catalog.find(caller.token, request.agent)]);
            const turn = isOpening(request.input)
                ? openingFor(conversation, entry, request.language, ids.next())
                : turnFor(conversation ? await messages.list(conversation.id) : [], request.input, ids);
            const agentThreadId = conversation?.contextId ?? ids.next();
            const sent: Run = { owner, entry, threadId, agentThreadId, turn };
            if (turn.kind === 'answer') {
                await messages.saveAnswer(threadId, turn.questionId, turn.choice);
                answered = sent;
            }
            const contents = await contentsOf(threadId, turn);
            const input = withChatTools(toThread(request.input, agentThreadId, toAgentMessages(turn.history, contents)));
            const events = await agUi.run(entry.agUiUrl, input, () => credentialsFor(entry, caller.token), current.signal);
            void relay(sent, events, current);
        } catch (e) {
            if (answered) await withdraw(answered).catch(() => undefined);
            live.release(threadId);
            throw e;
        }
        return current.follow();
    }

    /** Each run gets a new person's token, so that a long conversation never hands the agent an expired one. */
    async function credentialsFor(entry: CatalogAgent, personToken: string): Promise<AgentCredentials> {
        const [bearer, forwarded] = await Promise.all([tokens.agentToken(entry), tokens.personTokenFor(entry, personToken)]);
        return { ...(bearer ? { bearer } : {}), ...(forwarded ? { personToken: forwarded } : {}) };
    }

    /** Reads the agent's run to its end, whoever follows it, saving the conversation and the reply on the way. */
    async function relay(sent: Run, events: AsyncIterable<RunEvent>, current: LiveRun<RunEvent>): Promise<void> {
        const replies = newReplies();
        const calls: AskCalls = new Map();
        const actions: RunActions = new Map();
        const reasoning = newRunReasoning();
        let conversationId: string | undefined;
        let savedAt = 0;
        let failed = false;
        let finished = false;
        const save = async () => {
            if (!conversationId) return;
            for (const reply of repliesOf(replies)) await messages.saveReply(conversationId, reply);
            for (const thought of reasoning.messages.values()) await messages.saveReasoning(conversationId, thought);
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
        // A reasoning is saved as soon as it appears, with the text before it, so that it keeps its place before what
        // comes after it.
        const think = async (step: ReasoningEvent) => {
            const followed = conversationId ? followReasoning(reasoning, step) : undefined;
            if (!followed || !conversationId) return;
            if (followed.started) await breakText(followed.changed.id);
            else if (step.kind === 'end') await messages.saveReasoning(conversationId, followed.changed);
        };
        const stopThinking = async () => {
            if (!conversationId) return;
            for (const thought of endReasoning(reasoning)) await messages.saveReasoning(conversationId, thought);
        };
        try {
            for await (const event of events) {
                // Stopped, the agent's client ends the stream on an error of its own: the reply did not fail.
                if (current.signal.aborted && isAbortError(event)) break;
                current.push(fromThread(event, sent.threadId));
                reasoning.runId = startedRun(event) ?? reasoning.runId;
                if (!conversationId && isRunStarted(event)) {
                    const conversation = await record(sent);
                    conversationId = conversation.id;
                    current.push(customEvent('conversation', { conversationId, title: shownTitle(conversation), listed: conversation.listed }));
                }
                const text = textDelta(event);
                const call = startedCall(event);
                if (text || call || isTextMessageStart(event)) await stopThinking();
                if (text) addToReply(replies, text.messageId, text.delta);
                const thought = reasoningEvent(event);
                if (thought) await think(thought);
                if (isTextMessageEnd(event) || ((text || thought?.kind === 'text') && clock.now().getTime() - savedAt >= SAVE_INTERVAL_MS)) await save();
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
            if (conversationId) await saveEnded(conversationId, ended, endReasoning(reasoning)).catch((e: unknown) => current.push(runError(...failureOf(e))));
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
            title: turn.kind === 'answer' ? titleOf(turn.choice) : written ? titleOf(turn.message.text || (turn.message.files?.[0]?.name ?? '')) : '',
            createdAt: now,
            updatedAt: now,
            archived: false,
            listed: written
        });
        if (turn.kind === 'message') await messages.startTurn(conversation.id, turn.message, turn.contents);
        return conversation;
    }

    /** The bytes of the files of the message the run answers: new ones come with it, the chat keeps the others. */
    async function contentsOf(conversationId: string, turn: Turn): Promise<FileContent[]> {
        if (turn.kind !== 'message') return [];
        const { message, contents } = turn;
        if (contents.length || !message.files) return contents;
        return messages.fileContents(
            conversationId,
            message.files.map(file => file.id)
        );
    }

    async function saveEnded(conversationId: string, actions: ActionMessage[], thoughts: ReasoningMessage[]): Promise<void> {
        for (const action of actions) await messages.saveAction(conversationId, action);
        for (const thought of thoughts) await messages.saveReasoning(conversationId, thought);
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
