// Chatting with the agents of a conversation over AG-UI, relayed by the chat. The web app's thread is the conversation
// of the list; each agent gets a thread of its own, known only to the chat, and the messages the chat keeps, never
// those the browser sends. A message reaches each agent it names in a run of its own, on that agent's route, under the
// same message identifier: the chat keeps the message once. An agent replies only in a conversation that holds it, and
// writes one reply at a time there, while the other agents may write theirs.
// A run starts with the person's message, or with their answer to the question the agent asked in an earlier run.
// Every run checks that the agent is still in the catalog: suspended or removed, it is not reached.
// A run without any message lets an agent that speaks first greet the person before they write: the chat sends it the
// opening message the agent declares, which the person never sees.
// A message that names no agent is kept in a run that reaches none.
import { type AgentCredentials, type AgUiClient, isOpening, type RunEvent, type RunInput, toThread, withChatTools } from '../../ag-ui-client/index.ts';
import type { AgentCatalog, CatalogAgent } from '../../agent-catalog/index.ts';
import { ChatError } from '../../shared/errors.ts';
import type { Language } from '../../shared/language.ts';
import { viewFor } from '../domain/agent-view.ts';
import { agentOf, type Conversation, isConversationId, isOwnedBy, titleOf } from '../domain/conversation.ts';
import type { FileContent } from '../domain/file.ts';
import { type ChatMessage, inNamedOrder, newMessage, type Turn, titleSource } from '../domain/message.ts';
import { createLiveRuns, type RunSlot } from './live-runs.ts';
import type { Clock, ConversationStore, IdGenerator, MessageStore, TokenSource } from './ports.ts';
import { conversationEvent, createReplyRelay, type SentRun } from './reply-relay.ts';
import { openingFor, sentMessage, toAgentMessages, turnFor } from './turns.ts';

type CallerLike = { person: { username: string; name: string }; token: string };

/** `language`: the one the person's browser prefers, among those the chat speaks. */
export type RunRequest = { agent: string; input: RunInput; language: Language };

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
    const { relay, withdraw } = createReplyRelay({ store, messages, clock, ids, live });
    let lastAsked = 0;

    /** When the run arrived, never twice the same: the agents a message names keep the order their runs arrived in. */
    function arrival(): Date {
        lastAsked = Math.max(lastAsked + 1, clock.now().getTime());
        return new Date(lastAsked);
    }

    /** Another person's conversation is unknown to the caller, as is one the chat does not keep. */
    async function owned(owner: string, conversationId: string): Promise<Conversation> {
        const conversation = isConversationId(conversationId) ? await store.find(conversationId) : undefined;
        if (!isOwnedBy(conversation, owner)) throw new ChatError('unknown_conversation');
        return conversation;
    }

    /** Starts the agent's run and follows it; the events go on whether this connection stays or not. */
    async function run(caller: S, request: RunRequest): Promise<AsyncGenerator<RunEvent>> {
        const { threadId } = request.input;
        if (!isConversationId(threadId)) throw new ChatError('invalid_run');
        const slot = { conversationId: threadId, agent: request.agent };
        const current = live.reserve(slot, caller.person.username);
        const askedAt = arrival();
        let answered: SentRun | undefined;
        try {
            const [conversation, entry] = await Promise.all([owned(caller.person.username, threadId), catalog.find(caller.token, request.agent)]);
            const member = agentOf(conversation, request.agent);
            if (!member) throw new ChatError('agent_not_in_conversation');
            const stored = inNamedOrder(await messages.list(threadId));
            const turn = isOpening(request.input)
                ? openingFor(conversation, stored, entry, { language: request.language, id: ids.next() })
                : turnFor(stored, request.input, request.agent, ids);
            const sent: SentRun = { ...slot, turn, askedAt };
            if (turn.kind === 'answer') {
                await messages.saveAnswer(threadId, turn.questionId, turn.choice);
                answered = sent;
            }
            const readers = { agent: request.agent, person: caller.person.name, agentNames: new Map(conversation.agents.map(a => [a.agent, a.name])) };
            const received = toAgentMessages(
                viewFor(turn.history, request.agent),
                await contentsOf(threadId, turn),
                readers,
                turn.kind === 'answer' ? ids.next() : undefined
            );
            const input = withChatTools(toThread(request.input, member.contextId, received));
            const events = await agUi.run(entry.agUiUrl, input, () => credentialsFor(entry, caller.token), current.signal);
            void relay(sent, events, current);
        } catch (e) {
            if (answered) await withdraw(answered).catch(() => undefined);
            live.release(slot);
            throw e;
        }
        return current.follow();
    }

    /** Each run gets a new person's token, so that a long conversation never hands the agent an expired one. */
    async function credentialsFor(entry: CatalogAgent, personToken: string): Promise<AgentCredentials> {
        const [bearer, forwarded] = await Promise.all([tokens.agentToken(entry), tokens.personTokenFor(entry, personToken)]);
        return { ...(bearer ? { bearer } : {}), ...(forwarded ? { personToken: forwarded } : {}) };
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

    /**
     * Keeps a message of the person that names no agent, in a run that ends at once: no agent replies. Such a message
     * is always a new one; the agents read it quoted in the next message that names them.
     */
    async function note(caller: S, input: RunInput): Promise<AsyncGenerator<RunEvent>> {
        const { threadId, runId } = input;
        await owned(caller.person.username, threadId);
        const sent = sentMessage(input, ids);
        const stored: ChatMessage[] = await messages.list(threadId);
        if (stored.some(m => m.id === sent.id)) throw new ChatError('invalid_run');
        const message = newMessage(sent, []);
        const conversation = await store.resume(threadId, { title: titleOf(titleSource(message)), listed: true, at: clock.now() });
        await messages.startTurn(threadId, message, sent.files);
        return (async function* () {
            yield { type: 'RUN_STARTED', threadId, runId };
            yield conversationEvent(conversation);
            yield { type: 'RUN_FINISHED', threadId, runId };
        })();
    }

    /** The agent's run in progress, from its start; undefined when the agent is not writing in the conversation. */
    async function follow(caller: S, slot: RunSlot): Promise<AsyncGenerator<RunEvent> | undefined> {
        const owner = caller.person.username;
        const current = live.find(slot, owner);
        if (current) return current.follow();
        await owned(owner, slot.conversationId);
        return undefined;
    }

    /** Ends the agent's run in progress, once what the agent wrote is saved; the other agents go on. */
    async function stop(caller: S, slot: RunSlot): Promise<void> {
        const owner = caller.person.username;
        if (live.find(slot, owner)) return live.stop(slot, owner);
        await owned(owner, slot.conversationId);
    }

    return { run, note, follow, stop };
}
