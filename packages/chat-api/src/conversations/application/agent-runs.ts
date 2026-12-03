// Chatting with an agent over AG-UI, relayed by the chat. The web app's thread is the conversation of the list; the
// agent gets a thread of its own, known only to the chat, and the messages the chat keeps, never those the browser
// sends. The run goes on without the browser: its reply is saved as it is written, and only a stop ends it early.
// Nothing is saved before the agent starts the run: an agent that cannot be reached leaves no conversation behind.
// Every run checks that the agent is still in the catalog: suspended or removed, it is not reached.
import {
    type AgUiClient,
    customEvent,
    fromThread,
    isRunStarted,
    isTextMessageEnd,
    lastUserMessage,
    type RunEvent,
    type RunInput,
    runError,
    textDelta,
    toThread
} from '../../ag-ui-client/index.ts';
import type { AgentCatalog, CatalogAgent } from '../../agent-catalog/index.ts';
import { ChatError } from '../../shared/errors.ts';
import { type Conversation, isConversationId, isOwnedBy, shownTitle, titleOf } from '../domain/conversation.ts';
import { addToReply, type Replies, repliesOf, type Turn, turnOf } from '../domain/message.ts';
import { createLiveRuns, type LiveRun } from './live-runs.ts';
import type { Clock, ConversationStore, IdGenerator, MessageStore, TokenSource } from './ports.ts';

type CallerLike = { person: { username: string } };

export type RunRequest = { agent: string; input: RunInput };

/** The run as it reaches the agent: the web app's thread, the agent's own one, and the person's message. */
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
        const sent = lastUserMessage(request.input);
        if (!isConversationId(threadId) || !sent) throw new ChatError('invalid_run');
        const owner = caller.person.username;
        const current = live.reserve(threadId, owner);
        try {
            const conversation = await known(owner, threadId, request.agent);
            const entry = await catalog.find(request.agent);
            const turn = turnOf(conversation ? await messages.list(conversation.id) : [], sent, ids.next());
            const agentThreadId = conversation?.contextId ?? ids.next();
            const input = toThread(
                request.input,
                agentThreadId,
                turn.history.map(m => ({ id: m.id, role: m.role, content: m.text }))
            );
            const events = await agUi.run(entry.agUiUrl, input, () => tokens.agentToken(entry), current.signal);
            void relay({ owner, entry, threadId, agentThreadId, turn }, events, current);
        } catch (e) {
            live.release(threadId);
            throw e;
        }
        return current.follow();
    }

    /** Reads the agent's run to its end, whoever follows it, saving the conversation and the reply on the way. */
    async function relay(sent: Run, events: AsyncIterable<RunEvent>, current: LiveRun<RunEvent>): Promise<void> {
        const replies: Replies = new Map();
        let conversationId: string | undefined;
        let savedAt = 0;
        const save = async () => {
            if (!conversationId) return;
            for (const reply of repliesOf(replies)) await messages.saveReply(conversationId, reply);
            savedAt = clock.now().getTime();
        };
        try {
            for await (const event of events) {
                current.push(fromThread(event, sent.threadId));
                if (!conversationId && isRunStarted(event)) {
                    const conversation = await record(sent);
                    conversationId = conversation.id;
                    current.push(customEvent('conversation', { conversationId, title: shownTitle(conversation) }));
                }
                const text = textDelta(event);
                if (text) addToReply(replies, text.messageId, text.delta);
                if (isTextMessageEnd(event) || (text && clock.now().getTime() - savedAt >= SAVE_INTERVAL_MS)) await save();
            }
        } catch (e) {
            if (!current.signal.aborted) current.push(runError(...failureOf(e)));
        } finally {
            await save().catch((e: unknown) => current.push(runError(...failureOf(e))));
            live.release(sent.threadId);
        }
    }

    /** A conversation already in the list keeps its title: only the first message gives it. */
    async function record({ owner, entry, threadId, agentThreadId, turn }: Run): Promise<Conversation> {
        const now = clock.now();
        const conversation = await store.record({
            id: threadId,
            owner,
            agent: entry.agent,
            agentName: entry.name,
            contextId: agentThreadId,
            title: titleOf(turn.question.text),
            createdAt: now,
            updatedAt: now,
            archived: false
        });
        await messages.startTurn(conversation.id, turn.question);
        return conversation;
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

function failureOf(e: unknown): [code: string, message: string] {
    const error = e instanceof ChatError ? e : new ChatError('agent_error');
    return [error.code, error.message];
}
