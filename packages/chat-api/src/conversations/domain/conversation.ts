// Conversation of a person's list: the agent, its thread at the agent, its title, the date of its last message
// and whether it is archived. Its messages are kept apart (message.ts).

export type Conversation = {
    id: string;
    owner: string;
    /** Agent of the catalog, by its identifier on the platform. */
    agent: string;
    agentName: string;
    contextId: string;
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

/** Each person sees only their own conversations: someone else's is unknown to them. */
export const isOwnedBy = (conversation: Conversation | undefined, username: string): conversation is Conversation => conversation?.owner === username;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Identifiers are uuids in the database: anything else must not reach it. */
export const isConversationId = (id: string): boolean => UUID.test(id);
