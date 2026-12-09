// Marie's preferences, kept with her account by the chat API: the same on every computer and in every session.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../shared/api/client.ts';
import type { Preferences } from '../../../shared/api/types.ts';

/** `preferences` stays undefined until read, or when they cannot be: nothing is offered on a guess. */
export function usePreferences(): { preferences?: Preferences; choose: (preferences: Preferences) => Promise<void> } {
    const [preferences, setPreferences] = useState<Preferences>();
    useEffect(() => {
        let shown = true;
        api.preferences().then(
            read => shown && setPreferences(read),
            () => {}
        );
        return () => {
            shown = false;
        };
    }, []);
    const choose = useCallback(async (chosen: Preferences) => {
        setPreferences(await api.choosePreferences(chosen));
    }, []);
    return { preferences, choose };
}
