// Messages of each conversation in the chat's database, in the order the chat wrote them: identifiers come from the
// web app and the agent, so they neither order the messages nor are trusted to be unique across conversations.
import type pg from 'pg';
import { ChatError } from '../../shared/errors.ts';
import type { MessageStore } from '../application/ports.ts';
import type { AttachedFile, FileContent } from '../domain/file.ts';
import type { Action, ChatMessage } from '../domain/message.ts';

type Row = {
    id: string;
    role: ChatMessage['role'];
    text: string;
    choices: string[] | null;
    answer: string | null;
    tool_call_id: string | null;
    tool: string | null;
    tool_input: string | null;
    tool_result: string | null;
    failed: boolean;
    finished: boolean;
    reasoning: string | null;
    reasoning_ended: boolean;
    opening: boolean;
};

const COLUMNS = 'id, role, text, choices, answer, tool_call_id, tool, tool_input, tool_result, failed, finished, reasoning, reasoning_ended, opening';

type FileRow = { message_id: string; id: string; name: string; mime_type: string; size: number; content?: Buffer };

const FILE_COLUMNS = 'message_id, id, name, mime_type, size';

const fileOf = ({ id, name, mime_type, size }: FileRow): AttachedFile => ({ id, name, mimeType: mime_type, size });

/** Each message with its files, in the order they were attached. */
function withFiles(messages: ChatMessage[], files: FileRow[]): ChatMessage[] {
    const byMessage = Map.groupBy(files, file => file.message_id);
    return messages.map(m => {
        const attached = byMessage.get(m.id);
        return attached ? { ...m, files: attached.map(fileOf) } : m;
    });
}

function fromRow(row: Row): ChatMessage {
    const { id, role, text, choices, answer, tool_call_id } = row;
    if (row.tool !== null) return { id, role, text, action: actionOf(row, row.tool) };
    if (row.reasoning !== null) return { id, role, text, reasoning: row.reasoning_ended ? { text: row.reasoning, ended: true } : { text: row.reasoning } };
    if (row.opening) return { id, role, text, opening: true };
    if (!choices) return { id, role, text };
    // A question saved before the column existed was identified by the agent's call.
    const toolCallId = tool_call_id ?? id;
    return { id, role, text, question: answer === null ? { toolCallId, choices } : { toolCallId, choices, answer } };
}

function actionOf({ tool_call_id, tool_input, tool_result, failed, finished }: Row, tool: string): Action {
    const action: Action = { toolCallId: tool_call_id ?? '', tool, input: tool_input ?? '' };
    if (tool_result !== null) action.result = tool_result;
    if (failed) action.failed = true;
    if (finished) action.finished = true;
    return action;
}

export function createPgMessageStore(pool: Pick<pg.Pool, 'query'>): MessageStore {
    return {
        async list(conversationId) {
            const [messages, files] = await Promise.all([
                pool.query<Row>(`SELECT ${COLUMNS} FROM chat.messages WHERE conversation_id = $1 ORDER BY position`, [conversationId]),
                pool.query<FileRow>(`SELECT ${FILE_COLUMNS} FROM chat.files WHERE conversation_id = $1 ORDER BY position`, [conversationId])
            ]);
            return withFiles(messages.rows.map(fromRow), files.rows);
        },
        async startTurn(conversationId, question, files) {
            await pool.query(
                `INSERT INTO chat.messages (conversation_id, id, role, text, opening) VALUES ($1, $2, 'user', $3, $4)
                 ON CONFLICT (conversation_id, id) DO NOTHING`,
                [conversationId, question.id, question.text, question.opening ?? false]
            );
            for (const [position, file] of files.entries()) {
                await pool.query(
                    `INSERT INTO chat.files (conversation_id, message_id, id, position, name, mime_type, size, content)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (conversation_id, id) DO NOTHING`,
                    [conversationId, question.id, file.id, position, file.name, file.mimeType, file.size, file.data]
                );
            }
            await pool.query(
                `DELETE FROM chat.messages WHERE conversation_id = $1
                 AND position > (SELECT position FROM chat.messages WHERE conversation_id = $1 AND id = $2)`,
                [conversationId, question.id]
            );
        },
        async fileContents(conversationId, fileIds): Promise<FileContent[]> {
            const { rows } = await pool.query<Required<FileRow>>(
                `SELECT ${FILE_COLUMNS}, content FROM chat.files WHERE conversation_id = $1 AND id = ANY($2::text[]) ORDER BY position`,
                [conversationId, fileIds]
            );
            return rows.map(row => ({ ...fileOf(row), data: row.content }));
        },
        async saveReply(conversationId, reply) {
            await pool.query(
                `INSERT INTO chat.messages (conversation_id, id, role, text) VALUES ($1, $2, 'assistant', $3)
                 ON CONFLICT (conversation_id, id) DO UPDATE SET text = EXCLUDED.text
                 WHERE chat.messages.role = 'assistant' AND chat.messages.choices IS NULL AND chat.messages.tool IS NULL
                 AND chat.messages.reasoning IS NULL`,
                [conversationId, reply.id, reply.text]
            );
        },
        async saveQuestion(conversationId, question) {
            await pool.query(`INSERT INTO chat.messages (conversation_id, id, role, text, choices, tool_call_id) VALUES ($1, $2, 'assistant', $3, $4, $5)`, [
                conversationId,
                question.id,
                question.text,
                JSON.stringify(question.question.choices),
                question.question.toolCallId
            ]);
        },
        async saveAction(conversationId, { id, action }) {
            await pool.query(
                `INSERT INTO chat.messages (conversation_id, id, role, text, tool_call_id, tool, tool_input, tool_result, failed, finished)
                 VALUES ($1, $2, 'assistant', '', $3, $4, $5, $6, $7, $8)
                 ON CONFLICT (conversation_id, id) DO UPDATE
                 SET tool_input = EXCLUDED.tool_input, tool_result = EXCLUDED.tool_result, failed = EXCLUDED.failed, finished = EXCLUDED.finished
                 WHERE chat.messages.tool IS NOT NULL`,
                [conversationId, id, action.toolCallId, action.tool, action.input, action.result ?? null, action.failed ?? false, action.finished ?? false]
            );
        },
        async saveReasoning(conversationId, { id, reasoning }) {
            await pool.query(
                `INSERT INTO chat.messages (conversation_id, id, role, text, reasoning, reasoning_ended) VALUES ($1, $2, 'assistant', '', $3, $4)
                 ON CONFLICT (conversation_id, id) DO UPDATE SET reasoning = EXCLUDED.reasoning, reasoning_ended = EXCLUDED.reasoning_ended
                 WHERE chat.messages.reasoning IS NOT NULL`,
                [conversationId, id, reasoning.text, reasoning.ended ?? false]
            );
        },
        async saveAnswer(conversationId, questionId, choice) {
            const { rowCount } = await pool.query(
                `UPDATE chat.messages SET answer = $3
                 WHERE conversation_id = $1 AND id = $2 AND choices IS NOT NULL AND answer IS NULL`,
                [conversationId, questionId, choice]
            );
            if (rowCount === 0) throw new ChatError('question_answered');
        },
        async withdrawAnswer(conversationId, questionId) {
            await pool.query('UPDATE chat.messages SET answer = NULL WHERE conversation_id = $1 AND id = $2 AND choices IS NOT NULL', [
                conversationId,
                questionId
            ]);
        }
    };
}
