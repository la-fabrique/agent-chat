// Chat database (sql/schema.sql), applied at start: each person's list of conversations.
import { readFile } from 'node:fs/promises';
import type pg from 'pg';
import { ChatError } from '../../shared/errors.ts';
import type { ConversationStore } from '../application/ports.ts';
import { type Conversation, isConversationId } from '../domain/conversation.ts';

type Row = {
    id: string;
    owner: string;
    agent: string;
    agent_name: string;
    context_id: string;
    title: string;
    custom_title: string | null;
    created_at: Date;
    updated_at: Date;
    archived: boolean;
    listed: boolean;
};

const COLUMNS = 'id, owner, agent, agent_name, context_id, title, custom_title, created_at, updated_at, archived, listed';

const fromRow = (r: Row): Conversation => ({
    id: r.id,
    owner: r.owner,
    agent: r.agent,
    agentName: r.agent_name,
    contextId: r.context_id,
    title: r.title,
    ...(r.custom_title === null ? {} : { customTitle: r.custom_title }),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    archived: r.archived,
    listed: r.listed
});

// Advisory lock key of the migration: several instances share the database (chat-api and its test variants) and
// IF NOT EXISTS does not protect two simultaneous creations of the same schema in PostgreSQL.
const MIGRATION_LOCK = 8400;

/** Applies the schema, idempotent; waits until the database accepts connections. */
export async function migrate(pool: pg.Pool): Promise<void> {
    await waitForDatabase(pool);
    const schema = await readFile(new URL('../../../sql/schema.sql', import.meta.url), 'utf8');
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK]);
        await client.query(schema);
        await client.query('COMMIT');
    } catch (e) {
        await client.query('ROLLBACK');
        throw e;
    } finally {
        client.release();
    }
}

async function waitForDatabase(pool: pg.Pool): Promise<void> {
    for (let i = 0; ; i++) {
        try {
            await pool.query('SELECT 1');
            return;
        } catch (e) {
            if (i >= 30) throw e;
            await new Promise(r => setTimeout(r, 1000));
        }
    }
}

export function createPgConversationStore(pool: Pick<pg.Pool, 'query'>): ConversationStore {
    return {
        async record(c) {
            const { rows } = await pool.query<Row>(
                `INSERT INTO chat.conversations (${COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, $8, false, $9)
                 ON CONFLICT (owner, agent, context_id) DO UPDATE SET updated_at = EXCLUDED.updated_at, archived = false,
                   title = CASE WHEN chat.conversations.listed THEN chat.conversations.title ELSE EXCLUDED.title END,
                   listed = chat.conversations.listed OR EXCLUDED.listed
                 RETURNING ${COLUMNS}`,
                [c.id, c.owner, c.agent, c.agentName, c.contextId, c.title, c.createdAt, c.updatedAt, c.listed]
            );
            return fromRow(rows[0] as Row);
        },
        // Cursor on (updated_at, id), in the order of newestFirst: the conversations_owner_listed index serves it.
        // A search matches the shown title or a message the person reads (neither the opening message nor an action),
        // upper and lower case aside, as conversationMentions does.
        async listFor({ owner, archived, search, after, limit }) {
            // A tampered token must not reach the uuid conversion of the database.
            if (after && !isConversationId(after.id)) throw new ChatError('invalid_page');
            const { rows } = await pool.query<Row>(
                `SELECT ${COLUMNS} FROM chat.conversations c
                 WHERE owner = $1 AND archived = $2 AND listed AND ($3::timestamptz IS NULL OR (updated_at, id) < ($3::timestamptz, $4::uuid))
                   AND ($6::text IS NULL OR strpos(lower(coalesce(custom_title, title)), lower($6)) > 0
                     OR EXISTS (SELECT 1 FROM chat.messages m WHERE m.conversation_id = c.id AND NOT m.opening AND m.tool IS NULL
                                AND strpos(lower(m.text), lower($6)) > 0))
                 ORDER BY updated_at DESC, id DESC LIMIT $5`,
                [owner, archived, after?.updatedAt ?? null, after?.id ?? null, limit, search ?? null]
            );
            return rows.map(fromRow);
        },
        async find(id) {
            const { rows } = await pool.query<Row>(`SELECT ${COLUMNS} FROM chat.conversations WHERE id = $1`, [id]);
            return rows[0] && fromRow(rows[0]);
        },
        async remove(id) {
            await pool.query('DELETE FROM chat.conversations WHERE id = $1', [id]);
        },
        async setArchived(id, archived) {
            const { rows } = await pool.query<Row>(`UPDATE chat.conversations SET archived = $2 WHERE id = $1 RETURNING ${COLUMNS}`, [id, archived]);
            return fromRow(rows[0] as Row);
        },
        async setCustomTitle(id, customTitle) {
            const { rows } = await pool.query<Row>(`UPDATE chat.conversations SET custom_title = $2 WHERE id = $1 RETURNING ${COLUMNS}`, [
                id,
                customTitle ?? null
            ]);
            return fromRow(rows[0] as Row);
        }
    };
}
