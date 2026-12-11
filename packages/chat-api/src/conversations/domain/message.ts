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

/** `opening`: the message the chat sent the agent for it to speak first, which the person never wrote nor sees. */
export type ChatMessage = {
    id: string;
    role: 'user' | 'assistant';
    text: string;
    files?: AttachedFile[];
    question?: Question;
    action?: Action;
    reasoning?: Reasoning;
    opening?: true;
};

export type QuestionMessage = ChatMessage & { question: Question };

export type ActionMessage = ChatMessage & { action: Action };

export type ReasoningMessage = ChatMessage & { reasoning: Reasoning };

/** What the agent gets back of the conversation: everything but its own actions and reasoning. */
export const forAgent = (history: ChatMessage[]): ChatMessage[] => history.filter(m => !m.action && !m.reasoning);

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
export function openingTurn(declared: string, language: string, id: string): Turn {
    const message: ChatMessage = { id, role: 'user', text: `${declared}\n\nThe user's language is: ${language}`, opening: true };
    return { kind: 'message', message, history: [message], contents: [] };
}

/**
 * A message the chat does not know yet is a new one. The person's last message, sent again, asks for a new reply:
 * the replies that followed it go away, and the agent gets the message under `resentId`, because an agent that keeps
 * its own history takes a message id it already answered as history, with nothing new to answer. Any other known
 * message would rewrite the past, which the chat refuses, as would a new reply once the person answered a question
 * after their message: the agent may already have acted on that answer.
 */
export function turnOf(stored: ChatMessage[], sent: { id: string; text: string; files: FileContent[] }, resentId: string): Turn {
    const index = stored.findIndex(m => m.id === sent.id);
    if (index === -1) {
        if (!sent.id || (!sent.text.trim() && sent.files.length === 0)) throw new ChatError('empty_message');
        const files = sent.files.map(attachedFile);
        const message: ChatMessage = { id: sent.id, role: 'user', text: sent.text, ...(files.length ? { files } : {}) };
        return { kind: 'message', message, history: [...stored, message], contents: sent.files };
    }
    const message = stored[index];
    if (message?.role !== 'user' || stored.findLastIndex(m => m.role === 'user') !== index) throw new ChatError('invalid_run');
    if (stored.slice(index + 1).some(m => m.question?.answer !== undefined)) throw new ChatError('invalid_run');
    return { kind: 'message', message, history: [...stored.slice(0, index), { ...message, id: resentId }], contents: [] };
}

/** A question waits for the person until they answer it or write a new message, which leaves it unanswered. */
export function isWaiting(messages: ChatMessage[], index: number): boolean {
    const question = messages[index]?.question;
    return question !== undefined && question.answer === undefined && !messages.slice(index + 1).some(m => m.role === 'user');
}

/** The person answers a waiting question once, with one of its choices; the web app names the question by its id. */
export function answerTurn(stored: ChatMessage[], answer: { toolCallId: string; choice: string }): Turn {
    const index = stored.findIndex(m => m.id === answer.toolCallId && m.question);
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

export const repliesOf = (replies: Replies): ChatMessage[] => [...replies.texts].map(([id, text]) => ({ id, role: 'assistant', text }));
