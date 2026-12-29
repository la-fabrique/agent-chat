import type { Caller } from '../domain/caller.ts';

export interface TokenVerifier {
    /** Person a valid token issued for the chat API designates, with their groups; any other token is rejected. */
    verify(token: string): Promise<Omit<Caller, 'token'>>;
}

/** The identity provider no longer accepts the person's token, though it has not expired: their session has ended. */
export class PersonTokenRefused extends Error {}

export interface ServiceAccount {
    /** Token of the chat API's own account; with a scope, the token also targets that scope's audience. */
    token(scope?: string): Promise<string>;
    /** The person's token exchanged for one also issued for the scope's audience, on their behalf. PersonTokenRefused when that token is the cause. */
    exchange(personToken: string, scope: string): Promise<string>;
}

export interface AgentTokenVault {
    /** Fixed token stored for the agent; undefined when none is stored. */
    fixedToken(agent: string): Promise<string | undefined>;
}
