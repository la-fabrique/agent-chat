// Messages of a conversation as the chat keeps them: the person's messages and the files attached to them, the agent's
// replies, text only, the questions the agent asked the person, with their choices and the answer, the actions the
// agent ran and what it thought. The agent receives them all on every run but its actions and reasoning, and a file's
// bytes only in the run that answers its message: later runs name the file, so that a conversation does not grow by
// its files on every run.
import { ChatError } from '../../shared/errors.ts';
import { type AttachedFile, attachedFile, type FileContent } from './file.ts';

/**
 * A question of the agent: its text is the message's, its identifier the chat's. `toolCallId` is the agent's call,
 * which the agent may number afresh on every run, so it never identifies the question.
 */
export type Question = { toolCallId: string; choices: string[]; answer?: string };

/**
 * An action the agent ran itself: the tool, what the agent sent it, what it got back. `failed`: the reply failed before
 * the result came. `finished`: the reply finished without a result, which an agent need not stream.
 */
export type Action = { toolCallId: string; tool: string; input: string; result?: string; failed?: true; finished?: true };

/** What the agent thought, as it could be read; `ended` once it stopped thinking, or its reply ended. */
export type Reasoning = { text: string; ended?: true };

/**
 * `opening`: the message the chat sent an agent for it to speak first, which the person never wrote nor sees.
 * `agent`: the agent that wrote the message, or the one an opening message is for. `to`: the agents a message of the
 * person names, in the order the person named them; none, the message is for no agent.
 */
export type ChatMessage = {
    id: string;
    role: 'user' | 'assistant';
    text: string;
    agent?: string;
    to?: string[];
    files?: AttachedFile[];
    question?: Question;
    action?: Action;
    reasoning?: Reasoning;
    opening?: true;
};

export type QuestionMessage = ChatMessage & { question: Question };

export type ActionMessage = ChatMessage & { action: Action };

export type ReasoningMessage = ChatMessage & { reasoning: Reasoning };

/** A message the person wrote: neither a reply nor an opening message. */
export const isFromPerson = (message: ChatMessage): boolean => message.role === 'user' && !message.opening;

/**
 * Two agents may give their messages the same identifier: what an agent wrote is kept under its own name. The web app
 * following the reply derives the same identifier.
 */
export const ownedId = (agent: string, id: string): string => `${agent}:${id}`;

/** The identifier the agent gave, for a message it gets back. */
export const givenId = (agent: string, id: string): string => (id.startsWith(`${agent}:`) ? id.slice(agent.length + 1) : id);

/**
 * The replies to a message of the person in the order the person named their agents, whichever agent wrote first; what
 * an agent the message does not name wrote meanwhile stays before them.
 */
export function inNamedOrder(messages: ChatMessage[]): ChatMessage[] {
    const ordered: ChatMessage[] = [];
    let named: string[] = [];
    let since: ChatMessage[] = [];
    const rank = (message: ChatMessage) => named.indexOf(message.agent ?? '');
    const close = () => {
        ordered.push(
            ...since
                .map((message, index) => ({ message, index }))
                .sort((a, b) => rank(a.message) - rank(b.message) || a.index - b.index)
                .map(m => m.message)
        );
        since = [];
    };
    for (const message of messages) {
        if (!isFromPerson(message)) since.push(message);
        else {
            close();
            ordered.push(message);
            named = message.to ?? [];
        }
    }
    close();
    return ordered;
}

/**
 * What starts a run, the person's message or their answer to a question, and the conversation the agent receives.
 * `contents`: the bytes of the message's new files; a message sent again has its files already kept by the chat.
 */
export type Turn =
    | { kind: 'message'; message: ChatMessage; history: ChatMessage[]; contents: FileContent[] }
    | { kind: 'answer'; questionId: string; choice: string; history: ChatMessage[] };

/** The question and its answer as the person sees them: the agent's call stays between the chat and the agent. */
export type ShownMessage = Omit<ChatMessage, 'question'> & { question?: Omit<Question, 'toolCallId'> };

export const shownMessage = ({ question, ...message }: ChatMessage): ShownMessage => {
    if (!question) return message;
    const { toolCallId: _call, ...shown } = question;
    return { ...message, question: shown };
};

/**
 * The agent speaks first: it gets the message it declares, with the person's language so that it greets them in it,
 * as the only message of the conversation. An agent may refuse a run that does not end with a user message.
 */
export function openingTurn(stored: ChatMessage[], opening: { agent: string; declared: string; language: string }, id: string): Turn {
    const text = `${opening.declared}\n\nThe user's language is: ${opening.language}`;
    const message: ChatMessage = { id, role: 'user', text, agent: opening.agent, opening: true };
    return { kind: 'message', message, history: [...stored, message], contents: [] };
}

/** What titles a conversation from a message: its text, or the name of its first file. */
export const titleSource = (message: ChatMessage): string => message.text || (message.files?.[0]?.name ?? '');

/** A message the person wrote, as the web app sends it. */
export type SentMessage = { id: string; text: string; files: FileContent[] };

/** A message the chat does not know yet, for the agents it names; an empty one says nothing. */
export function newMessage(sent: SentMessage, to: string[]): ChatMessage {
    if (!sent.id || (!sent.text.trim() && sent.files.length === 0)) throw new ChatError('empty_message');
    const files = sent.files.map(attachedFile);
    return { id: sent.id, role: 'user', text: sent.text, to, ...(files.length ? { files } : {}) };
}

/**
 * A message the chat does not know yet is a new one. The person's last message, sent to an agent it does not name
 * yet, names it too: the person named several agents, and each one gets its own run. Sent again to an agent it names,
 * it asks that agent for a new reply: what the agent wrote after it goes away, the other agents' replies stay, and the
 * agent gets the message under `resentId`, because an agent that keeps its own history takes a message id it already
 * answered as history, with nothing new to answer. Any other known message would rewrite the past, which the chat
 * refuses, as would a new reply once the person answered a question the agent asked after their message: the agent
 * may already have acted on that answer.
 */
export function turnOf(stored: ChatMessage[], sent: SentMessage, agent: string, resentId: string): Turn {
    const index = stored.findIndex(m => m.id === sent.id);
    if (index === -1) {
        const message = newMessage(sent, [agent]);
        return { kind: 'message', message, history: [...stored, message], contents: sent.files };
    }
    const message = stored[index];
    if (!message || stored.findLastIndex(isFromPerson) !== index) throw new ChatError('invalid_run');
    const after = stored.slice(index + 1);
    if (after.some(m => m.agent === agent && m.question?.answer !== undefined)) throw new ChatError('invalid_run');
    const named = message.to ?? [];
    const received = named.includes(agent) ? { ...message, id: resentId } : { ...message, to: [...named, agent] };
    return { kind: 'message', message, history: [...stored.slice(0, index), received, ...after.filter(m => m.agent !== agent)], contents: [] };
}

/**
 * A question waits for the person until they answer it or write a new message to the agent that asked it, which leaves
 * it unanswered: a message to another agent, or to none, leaves it waiting.
 */
export function isWaiting(messages: ChatMessage[], index: number): boolean {
    const asked = messages[index];
    if (!asked?.question || asked.question.answer !== undefined) return false;
    const agent = asked.agent ?? '';
    return !messages.slice(index + 1).some(m => isFromPerson(m) && (m.to ?? []).includes(agent));
}

/**
 * The person answers a waiting question once, with one of its choices, in a run of the agent that asked it; the web
 * app names the question by its id.
 */
export function answerTurn(stored: ChatMessage[], answer: { toolCallId: string; choice: string }, agent: string): Turn {
    const index = stored.findIndex(m => m.id === answer.toolCallId && m.question && m.agent === agent);
    const question = stored[index]?.question;
    if (!question) throw new ChatError('invalid_run');
    if (!isWaiting(stored, index)) throw new ChatError('question_answered');
    if (!question.choices.includes(answer.choice)) throw new ChatError('not_a_choice');
    const history = stored.map((m, i) => (i === index ? { ...m, question: { ...question, answer: answer.choice } } : m));
    return { kind: 'answer', questionId: answer.toolCallId, choice: answer.choice, history };
}

/**
 * Replies of one run: an agent may write several text messages in a run, and go on with one after an action or a
 * question, which the protocol allows. `texts` by the chat's message; `open`: the chat's message each of the agent's
 * messages goes on in; `after`: the agent's last call.
 */
export type Replies = { texts: Map<string, string>; open: Map<string, string>; after?: string };

export const newReplies = (): Replies => ({ texts: new Map(), open: new Map() });

/**
 * What the agent writes after a call goes in a message of its own, after the call, even when it goes on with a message
 * it began before. Its id derives from the agent's message and call, so that the web app following the run, which
 * derives it the same way, finds it again.
 */
export function addToReply(replies: Replies, messageId: string, delta: string): void {
    const id = replies.open.get(messageId) ?? (replies.after ? `${messageId}~${replies.after}` : messageId);
    replies.open.set(messageId, id);
    replies.texts.set(id, (replies.texts.get(id) ?? '') + delta);
}

export function breakReplies(replies: Replies, toolCallId: string): void {
    replies.open.clear();
    replies.after = toolCallId;
}

export const repliesOf = (replies: Replies, agent: string): ChatMessage[] =>
    [...replies.texts].map(([id, text]) => ({ id: ownedId(agent, id), role: 'assistant', text, agent }));
