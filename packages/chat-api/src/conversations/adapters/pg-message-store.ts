// Messages of each conversation in the chat's database, in the order the chat wrote them: identifiers come from the
// web app and the agent, so they neither order the messages nor are trusted to be unique across conversations.
import type pg from 'pg';
import { ChatError } from '../../shared/errors.ts';
import type { MessageStore } from '../application/ports.ts';
import type { ChatMessage } from '../domain/message.ts';

type Row = { id: string; role: ChatMessage['role']; text: string; choices: string[] | null; answer: string | null; tool_call_id: string | null };

function fromRow({ id, role, text, choices, answer, tool_call_id }: Row): ChatMessage {
    if (!choices) return { id, role, text };
    // A question saved before the column existed was identified by the agent's call.
    const toolCallId = tool_call_id ?? id;
    return { id, role, text, question: answer === null ? { toolCallId, choices } : { toolCallId, choices, answer } };
}

export function createPgMessageStore(pool: Pick<pg.Pool, 'query'>): MessageStore {
    return {
        async list(conversationId) {
            const { rows } = await pool.query<Row>(
                'SELECT id, role, text, choices, answer, tool_call_id FROM chat.messages WHERE conversation_id = $1 ORDER BY position',
                [conversationId]
            );
            return rows.map(fromRow);
        },
        async startTurn(conversationId, question) {
            await pool.query(
                `INSERT INTO chat.messages (conversation_id, id, role, text) VALUES ($1, $2, 'user', $3)
                 ON CONFLICT (conversation_id, id) DO NOTHING`,
                [conversationId, question.id, question.text]
            );
            await pool.query(
                `DELETE FROM chat.messages WHERE conversation_id = $1
                 AND position > (SELECT position FROM chat.messages WHERE conversation_id = $1 AND id = $2)`,
                [conversationId, question.id]
            );
        },
        async saveReply(conversationId, reply) {
            await pool.query(
                `INSERT INTO chat.messages (conversation_id, id, role, text) VALUES ($1, $2, 'assistant', $3)
                 ON CONFLICT (conversation_id, id) DO UPDATE SET text = EXCLUDED.text
                 WHERE chat.messages.role = 'assistant' AND chat.messages.choices IS NULL`,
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
