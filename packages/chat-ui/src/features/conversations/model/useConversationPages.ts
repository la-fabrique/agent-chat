// Rows of the conversations page, active or archived, loaded in batches as the person scrolls: each batch follows the
// token returned by the previous one. An action done from the page (rename, archive, unarchive) updates the row or
// removes it, without reading again the rows already shown.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../../shared/api/client.ts';
import type { ConversationSummary } from '../../../shared/api/types.ts';

export type PagesState = {
    rows: ConversationSummary[];
    /** A batch is being read. */
    loading: boolean;
    /** No batch left to read: the bottom of the list is reached. */
    complete: boolean;
    error?: string;
};

const FIRST: PagesState = { rows: [], loading: true, complete: false };

export function useConversationPages(archived: boolean) {
    const [state, setState] = useState<PagesState>(FIRST);
    const nextPageToken = useRef<string>(undefined);
    // Each opened tab starts reading again: a batch of the tab left behind is not added to the other one.
    const generation = useRef(0);

    const load = useCallback(
        async (first: boolean) => {
            const current = ++generation.current;
            setState(s => ({ ...(first ? FIRST : s), loading: true, error: undefined }));
            try {
                const page = await api.conversations({ archived, pageToken: first ? undefined : nextPageToken.current });
                if (current !== generation.current) return;
                nextPageToken.current = page.nextPageToken;
                setState(s => ({ rows: [...(first ? [] : s.rows), ...page.conversations], loading: false, complete: !page.nextPageToken }));
            } catch (e) {
                if (current === generation.current) setState(s => ({ ...s, loading: false, error: e instanceof Error ? e.message : String(e) }));
            }
        },
        [archived]
    );

    useEffect(() => {
        void load(true);
    }, [load]);

    /** Next batch, when the bottom of the table becomes visible; no effect during a read or at the end of the list. */
    const loadMore = useCallback(() => {
        if (!state.loading && !state.complete && !state.error) void load(false);
    }, [state.loading, state.complete, state.error, load]);

    /** Changed conversation: it leaves the tab if it no longer belongs there, otherwise its row follows its title. */
    const apply = useCallback(
        (changed: ConversationSummary) =>
            setState(s => ({
                ...s,
                rows: changed.archived === archived ? s.rows.map(r => (r.id === changed.id ? changed : r)) : s.rows.filter(r => r.id !== changed.id)
            })),
        [archived]
    );

    return { ...state, loadMore, apply };
}
