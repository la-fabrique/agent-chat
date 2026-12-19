// Conversation of a person's list: the agents it holds, each with its own thread at the agent, its title, the date of
// its last message and whether it is archived. Its messages are kept apart (message.ts).

/**
 * An agent of the conversation, by its identifier in the catalog, with the name it was shown under when it joined:
 * its replies keep that name once the agent is no longer offered. `contextId`: the conversation's thread at that
 * agent, known only to the chat, so that two agents served by one runtime never share a session.
 */
export type ConversationAgent = { agent: string; name: string; contextId: string };

export type Conversation = {
    id: string;
    owner: string;
    /** In the order they joined. */
    agents: ConversationAgent[];
    /** Start of the person's first message. */
    title: string;
    /** Title given by the person, which replaces the start of the first message. */
    customTitle?: string;
    createdAt: Date;
    /** Date of the person's last message. */
    updatedAt: Date;
    /** Archived: out of the list, found among the archived ones. */
    archived: boolean;
    /** Listed once the person wrote in it: a greeting of the agent left unanswered stays out of the list. */
    listed: boolean;
};

const TITLE_LENGTH = 80;

/** Title taken from the first message: its start, without extra whitespace. */
export function titleOf(firstMessage: string): string {
    return firstMessage.replace(/\s+/g, ' ').trim().slice(0, TITLE_LENGTH).trimEnd();
}

/** Shown title: the person's one if there is one, otherwise the start of the first message. */
export const shownTitle = (conversation: Conversation): string => conversation.customTitle ?? conversation.title;

/** Title requested by the person; when empty, it gives way back to the start of the first message. */
export function customTitleOf(requested: string): string | undefined {
    return titleOf(requested) || undefined;
}

export const agentOf = (conversation: Conversation, agent: string): ConversationAgent | undefined => conversation.agents.find(a => a.agent === agent);

/** Each person sees only their own conversations: someone else's is unknown to them. */
export const isOwnedBy = (conversation: Conversation | undefined, username: string): conversation is Conversation => conversation?.owner === username;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Identifiers are uuids in the database: anything else must not reach it. */
export const isConversationId = (id: string): boolean => UUID.test(id);
