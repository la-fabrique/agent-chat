// State of a scenario: its conversations, the agents each holds, and the replies the person reads. A message reaches
// each agent it names in a run of its own, as the web app sends it.
import { randomUUID } from 'node:crypto';
import { After, defineParameterType, setDefaultTimeout, setWorldConstructor } from '@cucumber/cucumber';
import { type AgentChoice, ChatRefusal, type ReplyEvent, type SentFile, type StoredMessage, type UserMessage } from './clients/chat-api.ts';
import { AgentsWorld } from './world-agents.ts';

defineParameterType({ name: 'quoted', regexp: /"([^"]+)"/, transformer: (text: string) => text });

// A slow reply is waited for to its end in some scenarios.
setDefaultTimeout(20_000);

/** The reply as the person sees it: its events, its text, and the error shown instead or after it. */
export type Reply = { events: ReplyEvent[]; text: string; error?: string };

/** A reply still being written, followed by an open connection. */
type Writing = { conversationId: string; events: AsyncGenerator<ReplyEvent>; connection: AbortController };

const startsReply = (event: ReplyEvent) => event.type === 'TEXT_MESSAGE_CONTENT';

export class ScenarioWorld extends AgentsWorld {
    /** Titles of the agents each conversation of the scenario holds, in the order they joined. */
    private readonly held = new Map<string, string[]>();
    conversations: string[] = [];
    lastMessage?: UserMessage;
    /** The reply read last. */
    reply?: Reply;
    /** The last reply of each agent, by title. */
    replies = new Map<string, Reply>();
    refusal?: string;
    previousReply?: string;
    /** Conversations of the list a person opened, by id. */
    listed: string[] = [];
    offered: AgentChoice[] = [];
    reopened: StoredMessage[] = [];
    /** The reply being written that the scenario started last. */
    writing?: Writing;
    /** The replies being written, by the title of their agent. */
    writings = new Map<string, Writing>();
    /** Files attached to the message being written, not sent yet. */
    attached: SentFile[] = [];
    /** Bytes of the file Marie opened last. */
    openedFile?: Buffer;
    /** What the person dictated, waiting in the message box for them to send it. */
    dictated?: string;

    get conversation(): string {
        const id = this.conversations.at(-1);
        if (!id) throw new Error('no conversation in this scenario');
        return id;
    }

    /** Titles of the agents the conversation holds. */
    agentsOf(conversationId: string): string[] {
        const titles = this.held.get(conversationId);
        if (!titles) throw new Error(`conversation ${conversationId} was not started in this scenario`);
        return titles;
    }

    /** Title of the agent a conversation with a single agent talks with, or of its first agent. */
    agentOfConversation(conversationId: string): string {
        return this.agentsOf(conversationId)[0] ?? '';
    }

    /** Adds the agents to the conversation, as the web app does before it writes to them; the first one starts it. */
    async hold(person: string, conversationId: string, titles: string[]): Promise<void> {
        if (!this.conversations.includes(conversationId)) this.conversations.push(conversationId);
        const chat = await this.chat(person);
        for (const title of titles) {
            await chat.addAgent(conversationId, this.agentId(title));
            this.held.set(conversationId, [...new Set([...(this.held.get(conversationId) ?? []), title])]);
        }
    }

    /** A conversation the scenario does not know yet starts with the agent written to. */
    private async holdIfNew(person: string, conversationId: string, title: string): Promise<void> {
        if (!this.held.has(conversationId)) await this.hold(person, conversationId, [title]);
    }

    /** Writes and reads the whole reply; a refusal of the chat becomes the reply's error. */
    async write(person: string, title: string, text: string, conversationId: string = randomUUID()): Promise<Reply> {
        return this.send(person, title, { id: randomUUID(), text }, conversationId);
    }

    /** Writes a message with files in a new conversation and reads the whole reply. */
    async writeWithFiles(person: string, title: string, text: string, files: SentFile[]): Promise<Reply> {
        return this.send(person, title, { id: randomUUID(), text, files }, randomUUID());
    }

    /** Writes in a conversation of the scenario without naming an agent: its only agent replies, or the chat refuses it. */
    async writeIn(person: string, conversationId: string, text: string): Promise<Reply> {
        const titles = this.agentsOf(conversationId);
        if (titles.length === 1) return this.write(person, this.agentOfConversation(conversationId), text, conversationId);
        this.lastMessage = { id: randomUUID(), text };
        const chat = await this.chat(person);
        return this.readOrRefusal(() => chat.writeToNoAgent(conversationId, this.lastMessage as UserMessage));
    }

    /** Writes one message to the agents named, a run each in that order, and reads every reply to its end. */
    async writeTo(person: string, conversationId: string, text: string, titles: string[]): Promise<void> {
        this.lastMessage = { id: randomUUID(), text };
        await this.sendTo(person, conversationId, this.lastMessage, titles);
    }

    /** Sends the message to each agent named; a refusal of the chat becomes that agent's reply error. */
    async sendTo(person: string, conversationId: string, message: UserMessage, titles: string[]): Promise<void> {
        const chat = await this.chat(person);
        const streams: [string, AsyncIterable<ReplyEvent> | ChatRefusal][] = [];
        for (const title of titles) {
            const stream = await chat.write(this.agentId(title), conversationId, message).catch((e: unknown) => e);
            if (!(stream instanceof ChatRefusal) && stream instanceof Error) throw stream;
            streams.push([title, stream as AsyncIterable<ReplyEvent> | ChatRefusal]);
        }
        const read = await Promise.all(streams.map(async ([title, stream]) => [title, await replyOrRefusal(stream)] as const));
        for (const [title, reply] of read) this.replies.set(title, reply);
        this.reply = read.at(-1)?.[1];
    }

    /** Opens a conversation without writing, as the web app does for an agent that speaks first. */
    async open(person: string, title: string, conversationId: string = randomUUID()): Promise<Reply> {
        const chat = await this.chat(person);
        return this.readOrRefusal(async () => {
            await this.holdIfNew(person, conversationId, title);
            return chat.open(this.agentId(title), conversationId);
        }, title);
    }

    /** Sends the message again, as the web app does to ask for a new reply. */
    resend(person: string, message: UserMessage, conversationId: string, title = this.agentOfConversation(conversationId)): Promise<Reply> {
        return this.send(person, title, message, conversationId);
    }

    private async send(person: string, title: string, message: UserMessage, conversationId: string): Promise<Reply> {
        this.lastMessage = message;
        if (!this.conversations.includes(conversationId)) this.conversations.push(conversationId);
        const chat = await this.chat(person);
        return this.readOrRefusal(async () => {
            await this.holdIfNew(person, conversationId, title);
            return chat.write(this.agentId(title), conversationId, message);
        }, title);
    }

    /** Answers the question of the conversation's agent and reads the rest of the reply. */
    async answer(person: string, conversationId: string, questionId: string, choice: string): Promise<Reply> {
        const chat = await this.chat(person);
        const title = this.agentOfConversation(conversationId);
        return this.readOrRefusal(() => chat.answer(this.agentId(title), conversationId, questionId, choice), title);
    }

    /** A refusal of the chat becomes the reply's error. */
    private async readOrRefusal(run: () => Promise<AsyncIterable<ReplyEvent>>, title?: string): Promise<Reply> {
        this.reply = await replyOrRefusal(await run().catch((e: unknown) => e as Error));
        if (title) this.replies.set(title, this.reply);
        return this.reply;
    }

    /** Writes, then returns once the agent is under way (by default, has started its reply), keeping the connection open. */
    async startWriting(person: string, title: string, text: string, isUnderway = startsReply): Promise<void> {
        const conversationId = randomUUID();
        await this.hold(person, conversationId, [title]);
        await this.startWritingIn(person, conversationId, text, [title], isUnderway);
    }

    /** Writes one message to the agents named in a conversation, and returns once each is under way, connections open. */
    async startWritingIn(person: string, conversationId: string, text: string, titles: string[], isUnderway = startsReply): Promise<void> {
        this.lastMessage = { id: randomUUID(), text };
        const chat = await this.chat(person);
        for (const title of titles) {
            const connection = new AbortController();
            const events = await chat.write(this.agentId(title), conversationId, this.lastMessage, connection.signal);
            this.writing = { conversationId, events, connection };
            this.writings.set(title, this.writing);
        }
        for (const { events } of this.writings.values()) {
            // Read by hand: leaving a for-await loop would close the connection.
            for (let next = await events.next(); !next.done; next = await events.next()) {
                if (isUnderway(next.value)) break;
            }
        }
    }

    /** Reads to its end the reply the agent was writing. */
    async readWriting(title: string): Promise<Reply> {
        const writing = this.writings.get(title);
        if (!writing) throw new Error(`the "${title}" agent was not writing a reply in this scenario`);
        this.reply = await readReply(writing.events);
        this.replies.set(title, this.reply);
        return this.reply;
    }

    /** Runs an action expected to be refused, and keeps the reason. */
    async attempt(action: () => Promise<unknown>): Promise<void> {
        try {
            await action();
            this.refusal = undefined;
        } catch (e) {
            if (!(e instanceof ChatRefusal)) throw e;
            this.refusal = e.code;
        }
    }

    override async cleanUp(): Promise<void> {
        for (const { connection } of this.writings.values()) connection.abort();
        await super.cleanUp();
    }
}

async function replyOrRefusal(stream: AsyncIterable<ReplyEvent> | Error): Promise<Reply> {
    if (stream instanceof ChatRefusal) return { events: [], text: '', error: stream.code };
    if (stream instanceof Error) throw stream;
    return readReply(stream);
}

/** Reads the stream to its end. */
export async function readReply(events: AsyncIterable<ReplyEvent>): Promise<Reply> {
    const reply: Reply = { events: [], text: '' };
    for await (const event of events) {
        reply.events.push(event);
        if (event.type === 'TEXT_MESSAGE_CONTENT' && event.delta) reply.text += event.delta;
        if (event.type === 'RUN_ERROR') reply.error = event.code;
    }
    return reply;
}

setWorldConstructor(ScenarioWorld);

After(async function (this: ScenarioWorld) {
    await this.cleanUp();
});
