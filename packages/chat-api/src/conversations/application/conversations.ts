// Use cases of a signed-in person besides talking with an agent: choose an agent of the catalog, add it to a
// conversation, page through their conversations, read one again, rename and archive them.
import type { AgentCatalog } from '../../agent-catalog/index.ts';
import { ChatError } from '../../shared/errors.ts';
import { type Conversation, customTitleOf, isConversationId, isOwnedBy } from '../domain/conversation.ts';
import { type ConversationPage, type ListRequest, listQueryOf, pageOf } from '../domain/conversation-page.ts';
import type { FileContent } from '../domain/file.ts';
import { inNamedOrder, type ShownMessage, shownMessage } from '../domain/message.ts';
import type { Clock, ConversationStore, IdGenerator, MessageStore } from './ports.ts';

type CallerLike = { person: { username: string }; token: string };

/** Agent offered in the chat's list; `speaksFirst`: it greets the person before they write. */
export type AgentChoice = { agent: string; name: string; description: string; speaksFirst: boolean };

export type Conversations<S extends CallerLike> = ReturnType<typeof createConversations<S>>;

export function createConversations<S extends CallerLike>(deps: {
    catalog: AgentCatalog;
    store: ConversationStore;
    messages: MessageStore;
    clock: Clock;
    ids: IdGenerator;
}) {
    const { catalog, store, messages, clock, ids } = deps;

    async function owned(caller: S, conversationId: string): Promise<Conversation> {
        const conversation = isConversationId(conversationId) ? await store.find(conversationId) : undefined;
        if (!isOwnedBy(conversation, caller.person.username)) throw new ChatError('unknown_conversation');
        return conversation;
    }

    async function agents(caller: S): Promise<AgentChoice[]> {
        return (await catalog.list(caller.token)).map(({ agent, name, description, openingMessage }) => ({
            agent,
            name,
            description,
            speaksFirst: !!openingMessage
        }));
    }

    /**
     * Adds an agent the catalog offers the person to their conversation, with a thread of its own at that agent. The
     * first agent added starts the conversation, which is not listed before the person writes in it. An agent the
     * conversation already holds stays as it is.
     */
    async function addAgent(caller: S, conversationId: string, agent: string): Promise<Conversation> {
        if (!isConversationId(conversationId)) throw new ChatError('unknown_conversation');
        const { name } = await catalog.find(caller.token, agent);
        const now = clock.now();
        const started = {
            id: conversationId,
            owner: caller.person.username,
            agents: [],
            title: '',
            createdAt: now,
            updatedAt: now,
            archived: false,
            listed: false
        };
        if (!isOwnedBy(await store.create(started), caller.person.username)) throw new ChatError('unknown_conversation');
        return store.addAgent(conversationId, { agent, name, contextId: ids.next() });
    }

    /** One page of the person's conversations; one row more than asked tells whether another page follows. */
    async function list(caller: S, request: ListRequest): Promise<ConversationPage> {
        const { size, ...query } = listQueryOf(caller.person.username, request);
        return pageOf(await store.listFor({ ...query, limit: size + 1 }), { ...query, size });
    }

    /**
     * The conversation's messages and the agents' replies, each under its agent, a stopped or failed reply with what
     * it had written; never an opening message, which the person did not write.
     */
    async function history(caller: S, conversationId: string): Promise<ShownMessage[]> {
        await owned(caller, conversationId);
        return inNamedOrder(await messages.list(conversationId))
            .filter(m => !m.opening)
            .map(shownMessage);
    }

    /** A file of the person's conversation, with its bytes; another person's is unknown to them. */
    async function file(caller: S, conversationId: string, fileId: string): Promise<FileContent> {
        await owned(caller, conversationId);
        const [found] = await messages.fileContents(conversationId, [fileId]);
        if (!found) throw new ChatError('unknown_file');
        return found;
    }

    /** Takes the conversation out of the list, or puts it back; nothing is deleted. */
    async function setArchived(caller: S, conversationId: string, archived: boolean): Promise<Conversation> {
        await owned(caller, conversationId);
        return store.setArchived(conversationId, archived);
    }

    /** Renames without moving the conversation in the list; an empty title brings back the start of the first message. */
    async function rename(caller: S, conversationId: string, title: string): Promise<Conversation> {
        await owned(caller, conversationId);
        return store.setCustomTitle(conversationId, customTitleOf(title));
    }

    return {
        agents,
        addAgent,
        list,
        /** The person's conversation, as listed; another person's is unknown to them. */
        find: owned,
        history,
        file,
        archive: (caller: S, conversationId: string) => setArchived(caller, conversationId, true),
        unarchive: (caller: S, conversationId: string) => setArchived(caller, conversationId, false),
        rename
    };
}
