// The signed-in person's most recent active conversations, for the sidebar, read again at each change signalled by
// the chat (version), or those that mention what the person searches. The others, and the archived ones, are in the
// conversations page.
import { useEffect, useState } from 'react';
import { api } from '../../../shared/api/client.ts';
import type { ConversationSummary } from '../../../shared/api/types.ts';

/** Number of conversations in the sidebar; "Show more" opens the conversations page. */
export const RECENT_COUNT = 15;

/** `search`: the search the conversations answer, which the box may no longer show while the next one waits. */
export type ConversationsState =
    | { status: 'loading' }
    | { status: 'ready'; conversations: ConversationSummary[]; search: string }
    | { status: 'error'; message: string };

/** Wait after the last key typed, so that a search is not sent for every letter. */
export const SEARCH_DELAY_MS = 300;

export function useConversations(version: number, search: string): ConversationsState {
    const searched = useDebounced(search.trim(), SEARCH_DELAY_MS);
    const [state, setState] = useState<ConversationsState>({ status: 'loading' });
    useEffect(() => {
        let cancelled = false;
        // The version triggers the new read: a conversation created or continued moves up in the list.
        void version;
        api.conversations({ pageSize: RECENT_COUNT, search: searched || undefined }).then(
            page => !cancelled && setState({ status: 'ready', conversations: page.conversations, search: searched }),
            (e: unknown) => !cancelled && setState({ status: 'error', message: e instanceof Error ? e.message : String(e) })
        );
        return () => {
            cancelled = true;
        };
    }, [version, searched]);
    return state;
}

/** The value, once it has stopped changing for the delay. */
function useDebounced(value: string, delayMs: number): string {
    const [settled, setSettled] = useState(value);
    useEffect(() => {
        const timer = setTimeout(() => setSettled(value), delayMs);
        return () => clearTimeout(timer);
    }, [value, delayMs]);
    return settled;
}
