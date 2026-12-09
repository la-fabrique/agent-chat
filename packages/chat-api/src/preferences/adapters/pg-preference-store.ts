// Chat database (sql/schema.sql): one row per person who chose.
import type pg from 'pg';
import type { PreferenceStore } from '../application/ports.ts';

export function createPgPreferenceStore(pool: Pick<pg.Pool, 'query'>): PreferenceStore {
    return {
        async find(owner) {
            const { rows } = await pool.query<{ send_when_dictation_stops: boolean }>(
                'SELECT send_when_dictation_stops FROM chat.preferences WHERE owner = $1',
                [owner]
            );
            const row = rows[0];
            return row && { sendWhenDictationStops: row.send_when_dictation_stops };
        },
        async save(owner, preferences) {
            await pool.query(
                `INSERT INTO chat.preferences (owner, send_when_dictation_stops) VALUES ($1, $2)
                 ON CONFLICT (owner) DO UPDATE SET send_when_dictation_stops = EXCLUDED.send_when_dictation_stops`,
                [owner, preferences.sendWhenDictationStops]
            );
        }
    };
}
