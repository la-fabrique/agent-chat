// Signed-in person (GET /api/me), shared by the screens, once the sign-in to the identity provider is established.
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api } from '../api/client.ts';
import type { Me } from '../api/types.ts';
import { isSessionEnded, onSessionEnded, start } from './auth.ts';

export type SessionState = { status: 'loading' } | { status: 'signed-in'; me: Me } | { status: 'error'; message: string };

export function useSession(): SessionState {
    const [state, setState] = useState<SessionState>({ status: 'loading' });
    const started = useRef(false);
    useEffect(() => {
        // StrictMode mounts twice: the authorization code can be exchanged only once.
        if (started.current) return;
        started.current = true;
        void (async () => {
            try {
                // Without a user, the page leaves to sign in: the screen stays loading.
                if (!(await start())) return;
                setState({ status: 'signed-in', me: await api.me() });
            } catch (e) {
                setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
            }
        })();
    }, []);
    return state;
}

/** True once the identity provider has ended the person's session: nothing can be sent before they sign in again. */
export const useSessionEnded = () => useSyncExternalStore(onSessionEnded, isSessionEnded);

export const MeContext = createContext<Me | null>(null);

export function useMe(): Me {
    const me = useContext(MeContext);
    if (!me) throw new Error('useMe outside of MeContext');
    return me;
}
