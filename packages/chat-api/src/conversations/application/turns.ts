// What starts a run, read from the web app's request, and the messages the agent receives for it.
import {
    type AgentFile,
    answerOf,
    contentWithFiles,
    lastUserMessage,
    NO_ANSWER,
    questionMessages,
    type RunInput,
    type RunMessage
} from '../../ag-ui-client/index.ts';
import type { CatalogAgent } from '../../agent-catalog/index.ts';
import { ChatError } from '../../shared/errors.ts';
import type { Language } from '../../shared/language.ts';
import type { Conversation } from '../domain/conversation.ts';
import { acceptedFiles, type FileContent } from '../domain/file.ts';
import { answerTurn, type ChatMessage, forAgent, isWaiting, openingTurn, type Turn, turnOf } from '../domain/message.ts';
import type { IdGenerator } from './ports.ts';

/** The web app's last message says what starts the run: an answer to a question, or the person's message. */
export function turnFor(stored: ChatMessage[], input: RunInput, ids: IdGenerator): Turn {
    const answer = answerOf(input);
    if (answer) return answerTurn(stored, answer);
    const sent = lastUserMessage(input);
    if (!sent?.files) throw new ChatError('invalid_run');
    return turnOf(stored, { ...sent, files: acceptedFiles(sent.files, ids.next) }, ids.next());
}

export const isOpeningTurn = (turn: Turn): boolean => turn.kind === 'message' && turn.message.opening === true;

/** Only a conversation that does not exist yet opens, and only with an agent that speaks first. */
export function openingFor(conversation: Conversation | undefined, entry: CatalogAgent, language: Language, id: string): Turn {
    if (conversation || !entry.openingMessage) throw new ChatError('invalid_run');
    return openingTurn(entry.openingMessage, language, id);
}

/**
 * A question the person left for a new message gets a result all the same: no call stays without one. A file goes with
 * its bytes when they are among `contents`, the files of the message the run answers; otherwise by its name.
 */
export function toAgentMessages(history: ChatMessage[], contents: FileContent[]): RunMessage[] {
    const kept = forAgent(history);
    const bytes = new Map(contents.map(file => [file.id, file.data.toString('base64')]));
    return kept.flatMap((m, index) => {
        if (m.question) {
            const { toolCallId, choices, answer } = m.question;
            return questionMessages(m.id, { toolCallId, question: m.text, choices }, answer ?? (isWaiting(kept, index) ? undefined : NO_ANSWER));
        }
        if (!m.files) return [{ id: m.id, role: m.role, content: m.text }];
        const files = m.files.map(({ id, name, mimeType }): AgentFile => ({ name, mimeType, base64: bytes.get(id) }));
        return [{ id: m.id, role: m.role, content: contentWithFiles(m.text, files) }];
    });
}
