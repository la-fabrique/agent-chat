// Opening a file Marie attached: the chat API serves its bytes to her token only, so the browser cannot follow a plain
// link; the file is read, then handed to the browser as a download.
import { useCallback, useState } from 'react';
import { ApiError, api } from '../../../shared/api/client.ts';
import type { StoredFile } from '../../../shared/api/types.ts';

export function useFileOpener(conversationId: string | undefined) {
    const [error, setError] = useState<string>();
    const open = useCallback(
        async (file: StoredFile) => {
            if (!conversationId) return;
            setError(undefined);
            try {
                const url = URL.createObjectURL(await api.file(conversationId, file.id));
                const link = Object.assign(document.createElement('a'), { href: url, download: file.name });
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 0);
            } catch (e) {
                setError(e instanceof ApiError || e instanceof Error ? e.message : String(e));
            }
        },
        [conversationId]
    );
    return { open, error };
}
