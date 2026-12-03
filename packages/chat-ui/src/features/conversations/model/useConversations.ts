// The signed-in person's most recent active conversations, for the sidebar, read again at each change signalled by
// the chat (version). The others, and the archived ones, are in the conversations page.
import { useEffect, useState } from 'react';
import { api } from '../../../shared/api/client.ts';
import type { ConversationSummary } from '../../../shared/api/types.ts';

/** Number of conversations in the sidebar; "Show more" opens the conversations page. */
export const RECENT_COUNT = 15;

export type ConversationsState = { status: 'loading' } | { status: 'ready'; conversations: ConversationSummary[] } | { status: 'error'; message: string };

export function useConversations(version: number): ConversationsState {
    const [state, setState] = useState<ConversationsState>({ status: 'loading' });
    useEffect(() => {
        let cancelled = false;
        // The version triggers the new read: a conversation created or continued moves up in the list.
        void version;
        api.conversations({ pageSize: RECENT_COUNT }).then(
            page => !cancelled && setState({ status: 'ready', conversations: page.conversations }),
            (e: unknown) => !cancelled && setState({ status: 'error', message: e instanceof Error ? e.message : String(e) })
        );
        return () => {
            cancelled = true;
        };
    }, [version]);
    return state;
}
