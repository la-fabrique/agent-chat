// Ports of the conversations module: the chat's database (conversations and their messages), the agent's token,
// clock and identifiers.

import type { CatalogAgent } from '../../agent-catalog/index.ts';
import type { Conversation, ConversationAgent } from '../domain/conversation.ts';
import type { ListQuery } from '../domain/conversation-page.ts';
import type { FileContent } from '../domain/file.ts';
import type { ActionMessage, ChatMessage, QuestionMessage, ReasoningMessage } from '../domain/message.ts';

export interface ConversationStore {
    /** Records the conversation unless its identifier is already taken; returns the one kept under that identifier. */
    create(conversation: Conversation): Promise<Conversation>;
    /** Adds the agent to the conversation, last; an agent it already holds stays as it is. Returns the conversation. */
    addAgent(id: string, agent: ConversationAgent): Promise<Conversation>;
    /**
     * Dates the conversation's resumption and unarchives it; a conversation keeps its title and stays listed once it
     * is, a conversation not listed yet takes them; returns it.
     */
    resume(id: string, resumption: { title: string; listed: boolean; at: Date }): Promise<Conversation>;
    /**
     * At most `limit` listed conversations of the requested page, newest first (order of `newestFirst`); with a search,
     * only those that mention it, upper and lower case aside, in their shown title, a message the person reads or
     * one of their answers (never the opening message nor an action).
     */
    listFor(query: Omit<ListQuery, 'size'> & { limit: number }): Promise<Conversation[]>;
    find(id: string): Promise<Conversation | undefined>;
    /** Removes the conversation and its messages. */
    remove(id: string): Promise<void>;
    /** Archives or unarchives, without changing its date; returns the conversation. */
    setArchived(id: string, archived: boolean): Promise<Conversation>;
    /** Sets or removes the title chosen by the person, without changing the date; returns the conversation. */
    setCustomTitle(id: string, customTitle: string | undefined): Promise<Conversation>;
}

export interface MessageStore {
    /**
     * Messages of the conversation, in the order they were written, each with its files but not their bytes; a message
     * of the person with the agents it names, in the order they were asked.
     */
    list(conversationId: string): Promise<ChatMessage[]>;
    /**
     * Adds the person's message and its files if it is new. With an agent asked: the message names it, from the first
     * time it was asked, and everything that agent wrote after the message is removed. An opening message is only added.
     */
    startTurn(conversationId: string, message: ChatMessage, files: FileContent[], asked?: Asked): Promise<void>;
    /** Removes the opening message of the agent and what the agent wrote: a greeting that failed leaves nothing. */
    removeGreeting(conversationId: string, agent: string): Promise<void>;
    /** The files of the conversation among `fileIds`, with their bytes, in the order they were attached. */
    fileContents(conversationId: string, fileIds: string[]): Promise<FileContent[]>;
    /** Adds the agent's reply, or replaces its text; never touches a message of the person, a question, an action or a reasoning. */
    saveReply(conversationId: string, reply: ChatMessage): Promise<void>;
    /** Adds the agent's question, under an identifier of the chat. */
    saveQuestion(conversationId: string, question: QuestionMessage): Promise<void>;
    /** Adds the agent's action, or updates its input, result and failure; keeps the place of its first save. */
    saveAction(conversationId: string, action: ActionMessage): Promise<void>;
    /** Adds what the agent thought, or updates its text and end; keeps the place of its first save. */
    saveReasoning(conversationId: string, reasoning: ReasoningMessage): Promise<void>;
    /** Records the person's answer to a question; ChatError question_answered when it already has one. */
    saveAnswer(conversationId: string, questionId: string, choice: string): Promise<void>;
    /** Takes back the answer of a run the agent never started: the question waits again. */
    withdrawAnswer(conversationId: string, questionId: string): Promise<void>;
}

/** An agent a message of the person names, and when its run arrived: the agents of a message keep that order. */
export type Asked = { agent: string; at: Date };

/** Tokens presented to an agent, as the agent declares them. */
export interface TokenSource {
    /** Undefined when the agent requires no token. */
    agentToken(agent: CatalogAgent): Promise<string | undefined>;
    /** The person's token, issued for the agent; undefined when the agent does not need to know who writes. */
    personTokenFor(agent: CatalogAgent, personToken: string): Promise<string | undefined>;
}

export interface Clock {
    now(): Date;
}

export interface IdGenerator {
    next(): string;
}
