// Actions on a conversation of the list, from the list or from the shown conversation: rename it, archive it (it
// leaves the list without erasing anything at the agent) or unarchive it.
import { useCallback, useState } from 'react';
import { api } from '../api/client.ts';
import type { ConversationSummary } from '../api/types.ts';

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function useConversationActions() {
    const [error, setError] = useState<string>();

    /** Runs the action; returns the updated conversation if the API did it, otherwise keeps the reason. */
    const run = useCallback(async (action: () => Promise<ConversationSummary>): Promise<ConversationSummary | undefined> => {
        setError(undefined);
        try {
            return await action();
        } catch (e) {
            setError(messageOf(e));
            return undefined;
        }
    }, []);

    const rename = useCallback((conversationId: string, title: string) => run(() => api.rename(conversationId, title)), [run]);
    const setArchived = useCallback(
        (conversationId: string, archived: boolean) => run(() => (archived ? api.archive(conversationId) : api.unarchive(conversationId))),
        [run]
    );

    return { error, rename, setArchived };
}
