// The person's web app signed them in with the authorization server and presents their token on every request; the
// API checks it and forwards it to no one.

/** `locale`: the language the person chose in their account, when they chose one. */
export type Person = { username: string; name: string; locale?: string };

export type Caller = { person: Person };

/** Token of a "Bearer <token>" Authorization header; undefined without a token. */
export function bearerOf(authorization: string | undefined): string | undefined {
    const match = /^Bearer\s+(\S+)$/i.exec(authorization ?? '');
    return match?.[1];
}
