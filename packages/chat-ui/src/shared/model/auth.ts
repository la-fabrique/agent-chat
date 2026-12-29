// The person's token targets the chat API (aud chat-api), the only one that reaches the agents.
import { createOidcAuth } from 'core-ui/auth';
import { readConfig } from '../api/config.ts';

const config = await readConfig();
const auth = createOidcAuth({ authority: config.oidcAuthority, clientId: config.oidcClientId, homePath: '/' });

export const { start, currentUser } = auth;
export const authFetch = auth.fetch;
export const login = () => auth.signIn();
export const logout = () => auth.signOut();

// The provider ended the session, from another app for instance: nothing works before the person signs in again.
auth.onSessionEnded(() => void login());
