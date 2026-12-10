// The person's web app signed them in with the authorization server and presents their token on every request; the
// API checks it, and exchanges it for a token meant for the agent registry, which shows each person their own agents.

export type Person = { username: string; name: string };

/** `groups`: the person's groups at the authorization server, by name; `token`: the one they presented. */
export type Caller = { person: Person; groups: string[]; token: string };

/** Token of a "Bearer <token>" Authorization header; undefined without a token. */
export function bearerOf(authorization: string | undefined): string | undefined {
    const match = /^Bearer\s+(\S+)$/i.exec(authorization ?? '');
    return match?.[1];
}
