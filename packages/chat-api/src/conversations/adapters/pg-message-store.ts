// Messages of each conversation in the chat's database, in the order the chat wrote them: identifiers come from the
// web app and the agent, so they neither order the messages nor are trusted to be unique across conversations.
import type pg from 'pg';
import type { MessageStore } from '../application/ports.ts';
import type { ChatMessage } from '../domain/message.ts';

type Row = { id: string; role: ChatMessage['role']; text: string };

export function createPgMessageStore(pool: Pick<pg.Pool, 'query'>): MessageStore {
    return {
        async list(conversationId) {
            const { rows } = await pool.query<Row>('SELECT id, role, text FROM chat.messages WHERE conversation_id = $1 ORDER BY position', [conversationId]);
            return rows.map(({ id, role, text }) => ({ id, role, text }));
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
                 ON CONFLICT (conversation_id, id) DO UPDATE SET text = EXCLUDED.text WHERE chat.messages.role = 'assistant'`,
                [conversationId, reply.id, reply.text]
            );
        }
    };
}
