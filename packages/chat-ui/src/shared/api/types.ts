// Types of the contract between the web app and the chat API (packages/chat-api, /api routes). A reply streams as
// AG-UI events, relayed unchanged from the agent, plus one custom event of the chat naming the conversation.

/** AG-UI event of a reply; the types the web app does not show (encrypted reasoning, other tool events) are ignored. */
export type RunEvent =
    | { type: 'RUN_STARTED'; runId: string }
    | { type: 'RUN_FINISHED' }
    | { type: 'TOOL_CALL_START'; toolCallId: string; toolCallName: string }
    | { type: 'TOOL_CALL_ARGS'; toolCallId: string; delta: string }
    | { type: 'TOOL_CALL_END'; toolCallId: string }
    | { type: 'TOOL_CALL_RESULT'; toolCallId: string; content: unknown }
    | { type: 'TEXT_MESSAGE_START' | 'TEXT_MESSAGE_END'; messageId: string }
    | { type: 'TEXT_MESSAGE_CONTENT' | 'TEXT_MESSAGE_CHUNK'; messageId: string; delta: string }
    | { type: 'REASONING_MESSAGE_CONTENT'; messageId: string; delta: string }
    | { type: 'REASONING_MESSAGE_CHUNK'; messageId?: string; delta?: string }
    | { type: 'REASONING_MESSAGE_END'; messageId: string }
    | { type: 'RUN_ERROR'; code?: string; message: string }
    | { type: 'CUSTOM'; name: string; value: unknown }
    | { type: string };

/**
 * Value of the chat's custom event, sent once the agent started the run and the conversation is saved; `listed` once
 * Marie wrote in it, a greeting of the agent alone staying out of her list.
 */
export type ConversationEvent = { conversationId: string; title: string; listed: boolean };

export type Me = { username: string; name?: string };

/**
 * Link to another app of the company meant for the signed-in person (GET /api/me/app-links). `label.key` is a key of
 * the texts, `fallback` shown when the language has none; `icon` is a Lucide icon name.
 */
export type AppLink = { label: { key: string; fallback?: string }; url: string; icon?: string; newTab?: boolean };

/** Agent offered by the chat, named by its catalog identifier (GET /api/agents); `speaksFirst`: it greets Marie. */
export type AgentChoice = { agent: string; name: string; description: string; speaksFirst: boolean };

/** A question of the agent: the choices it offers Marie, and her answer once given. */
export type StoredQuestion = { choices: string[]; answer?: string };

/**
 * An action the agent ran itself: the tool, what it sent it, what it got back once it came, whether the reply failed
 * before the result, and whether it finished without one, which an agent need not send.
 */
export type StoredAction = { toolCallId: string; tool: string; input: string; result?: string; failed?: true; finished?: true };

/** What the agent thought, as it could be read; `ended` once it stopped thinking or its reply ended. */
export type StoredReasoning = { text: string; ended?: true };

/** A file Marie attached to her message, as the chat keeps it; its bytes are read on their own route. */
export type StoredFile = { id: string; name: string; mimeType: string; size: number };

/**
 * A message of a conversation as the chat keeps it: text, the files Marie attached, for a question of the agent its
 * choices, an action, or what the agent thought. `agent`: the agent that wrote it; `to`: the agents a message of
 * Marie names, in the order she named them.
 */
export type StoredMessage = {
    id: string;
    role: 'user' | 'assistant';
    text: string;
    agent?: string;
    to?: string[];
    files?: StoredFile[];
    question?: StoredQuestion;
    action?: StoredAction;
    reasoning?: StoredReasoning;
};

/** A file Marie sends with her message, its bytes in base64. */
export type OutgoingFile = { name: string; mimeType: string; size: number; base64: string };

/** An agent a conversation holds, with the name it joined under. */
export type ConversationAgent = { agent: string; name: string };

/**
 * Conversation of the list: its agents, in the order they joined, its title (start of the first message, or the one
 * the person gave), `updatedAt` the date of its last message; archived, it leaves the list.
 */
export type ConversationSummary = { id: string; agents: ConversationAgent[]; title: string; updatedAt: string; archived: boolean };

/** Page of the list (GET /api/conversations): `nextPageToken`, absent on the last page, asks for the next one. */
export type ConversationPage = { conversations: ConversationSummary[]; nextPageToken?: string };

/** Page asked for: active or archived, its size (30 by default on the API side) and the token of the previous one. */
/** A search looks through the active conversations only. */
export type PageRequest = { archived?: boolean; search?: string; pageSize?: number; pageToken?: string };

/** What the person chose for the chat, kept with their account (GET and PUT /api/me/preferences). */
export type Preferences = { sendWhenDictationStops: boolean };
