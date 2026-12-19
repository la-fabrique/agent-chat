// What starts a run, read from the web app's request, and the messages the agent receives for it.
import {
    type AgentFile,
    answerOf,
    contentWithFiles,
    fileMention,
    lastUserMessage,
    NO_ANSWER,
    questionMessages,
    type RunInput,
    type RunMessage
} from '../../ag-ui-client/index.ts';
import type { CatalogAgent } from '../../agent-catalog/index.ts';
import { ChatError } from '../../shared/errors.ts';
import type { Language } from '../../shared/language.ts';
import { type AgentTurn, type AgentView, quoteBlock } from '../domain/agent-view.ts';
import type { Conversation } from '../domain/conversation.ts';
import { acceptedFiles, type FileContent } from '../domain/file.ts';
import { answerTurn, type ChatMessage, givenId, openingTurn, type SentMessage, type Turn, turnOf } from '../domain/message.ts';
import type { IdGenerator } from './ports.ts';

/** The person's message as the web app sends it, its files accepted. */
export function sentMessage(input: RunInput, ids: IdGenerator): SentMessage {
    const sent = lastUserMessage(input);
    if (!sent?.files) throw new ChatError('invalid_run');
    return { ...sent, files: acceptedFiles(sent.files, ids.next) };
}

/** The web app's last message says what starts the run: an answer to a question, or the person's message. */
export function turnFor(stored: ChatMessage[], input: RunInput, agent: string, ids: IdGenerator): Turn {
    const answer = answerOf(input);
    if (answer) return answerTurn(stored, answer, agent);
    return turnOf(stored, sentMessage(input, ids), agent, ids.next());
}

export const isOpeningTurn = (turn: Turn): boolean => turn.kind === 'message' && turn.message.opening === true;

/**
 * An agent speaks first only when it declares an opening message, once, and before the person writes: the
 * conversation is then under way.
 */
export function openingFor(conversation: Conversation, stored: ChatMessage[], entry: CatalogAgent, opening: { language: Language; id: string }): Turn {
    const greeted = stored.some(m => m.opening && m.agent === entry.agent);
    if (conversation.listed || greeted || !entry.openingMessage) throw new ChatError('invalid_run');
    return openingTurn(stored, { agent: entry.agent, declared: entry.openingMessage, language: opening.language }, opening.id);
}

/** Who reads the conversation and who wrote in it: the agent, the names of its agents and of the person. */
export type Readers = { agent: string; person: string; agentNames: Map<string, string> };

/**
 * A question the person left for a new message gets a result all the same: no call stays without one. A file goes with
 * its bytes when they are among `contents`, the files of the message the run answers; otherwise by its name. Every
 * message carries its author's name. `unreadId`: when given, the turns no message quoted yet go in a message of their
 * own, for a run that carries no message of the person.
 */
export function toAgentMessages(view: AgentView, contents: FileContent[], readers: Readers, unreadId?: string): RunMessage[] {
    const bytes = new Map(contents.map(file => [file.id, file.data.toString('base64')]));
    const messages = view.turns.flatMap(turn => turnMessages(turn, bytes, readers));
    if (unreadId === undefined || view.unread.length === 0) return messages;
    return [...messages, { id: unreadId, role: 'user', name: readers.person, content: quoteOf(view.unread, readers) }];
}

function turnMessages({ message: m, quoted, waiting }: AgentTurn, bytes: Map<string, string>, readers: Readers): RunMessage[] {
    if (m.question) {
        const { toolCallId, choices, answer } = m.question;
        const [call, ...result] = questionMessages(m.id, { toolCallId, question: m.text, choices }, answer ?? (waiting ? undefined : NO_ANSWER));
        return call ? [{ ...call, name: authorOf(m, readers) }, ...result] : [];
    }
    const base = { id: givenId(readers.agent, m.id), role: m.role, name: authorOf(m, readers) };
    const text = quoted.length ? `${quoteOf(quoted, readers)}\n\n${m.text}` : m.text;
    if (!m.files) return [{ ...base, content: text }];
    const files = m.files.map(({ id, name, mimeType }): AgentFile => ({ name, mimeType, base64: bytes.get(id) }));
    return [{ ...base, content: contentWithFiles(text, files) }];
}

const authorOf = (message: ChatMessage, readers: Readers): string =>
    message.role === 'user' ? readers.person : (readers.agentNames.get(message.agent ?? '') ?? message.agent ?? '');

/** A file of a quoted message is quoted by its name only. */
const quoteOf = (turns: ChatMessage[], readers: Readers): string =>
    quoteBlock(turns.map(m => ({ author: authorOf(m, readers), text: [m.text, ...(m.files ?? []).map(fileMention)].filter(Boolean).join('\n') })));
