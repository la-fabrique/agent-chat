// Signs a person in the way the chat's web app does (authorization code with PKCE, public client): the realm grants
// no password shortcut, so the test fills in Keycloak's login form like a browser would. A service account gets its
// token by the client credentials grant, as a pipeline would.
import { createHash, createPublicKey, createVerify, randomBytes } from 'node:crypto';

const CLIENT_ID = 'chat-ui';
const REDIRECT_URI = 'http://localhost:5175/';

export async function signIn(issuer: string, username: string, password: string): Promise<string> {
    const verifier = randomBytes(32).toString('base64url');
    const authorize = new URL(`${issuer}/protocol/openid-connect/auth`);
    authorize.search = new URLSearchParams({
        client_id: CLIENT_ID,
        redirect_uri: REDIRECT_URI,
        response_type: 'code',
        scope: 'openid',
        code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 'S256'
    }).toString();

    const loginPage = await fetch(authorize, { redirect: 'manual' });
    const cookies = cookiesOf(loginPage);
    const action = /<form[^>]*action="([^"]+)"/.exec(await loginPage.text())?.[1];
    if (!action) throw new Error(`no login form for ${username} (status ${loginPage.status})`);

    const login = await fetch(action.replaceAll('&amp;', '&'), {
        method: 'POST',
        redirect: 'manual',
        headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: cookies },
        body: new URLSearchParams({ username, password, credentialId: '' })
    });
    const code = new URL(login.headers.get('location') ?? '', REDIRECT_URI).searchParams.get('code');
    if (!code) throw new Error(`sign-in refused for ${username} (status ${login.status})`);

    const token = await fetch(`${issuer}/protocol/openid-connect/token`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', client_id: CLIENT_ID, redirect_uri: REDIRECT_URI, code, code_verifier: verifier })
    });
    const body = (await token.json()) as { access_token?: string };
    if (!body.access_token) throw new Error(`no token for ${username} (status ${token.status})`);
    return body.access_token;
}

function cookiesOf(response: Response): string {
    return response.headers
        .getSetCookie()
        .map(cookie => cookie.split(';')[0])
        .join('; ');
}

/** Token of a confidential client's service account; with a scope, the token also targets that scope's audience. */
export async function serviceAccountToken(issuer: string, client: { id: string; secret: string; scope?: string }): Promise<string> {
    const form = new URLSearchParams({ grant_type: 'client_credentials', client_id: client.id, client_secret: client.secret });
    if (client.scope) form.set('scope', client.scope);
    const response = await fetch(`${issuer}/protocol/openid-connect/token`, { method: 'POST', body: form });
    const body = (await response.json()) as { access_token?: string };
    if (!body.access_token) throw new Error(`no token for ${client.id} (status ${response.status})`);
    return body.access_token;
}

export type VerifiedClaims = { sub: string; aud: string[] };

/**
 * Claims of a token checked the way an agent's tool checks any OIDC token: signed with one of the realm's keys, issued
 * by it and not expired. Throws otherwise.
 */
export async function verifiedClaims(issuer: string, token: string): Promise<VerifiedClaims> {
    const [header, payload, signature] = token.split('.');
    if (!header || !payload || !signature) throw new Error('not a JWT');
    const { kid, alg } = JSON.parse(Buffer.from(header, 'base64url').toString()) as { kid?: string; alg?: string };
    if (alg !== 'RS256') throw new Error(`unexpected algorithm ${alg}`);
    const { keys } = (await (await fetch(`${issuer}/protocol/openid-connect/certs`)).json()) as { keys: { kid?: string; kty: string; n: string; e: string }[] };
    const jwk = keys.find(key => key.kid === kid);
    if (!jwk) throw new Error(`no key ${kid} in the realm`);
    const signed = createVerify('RSA-SHA256')
        .update(`${header}.${payload}`)
        .verify(createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(signature, 'base64url'));
    if (!signed) throw new Error('signature does not match');
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { iss?: string; exp?: number; sub?: string; aud?: string | string[] };
    if (claims.iss !== issuer) throw new Error(`issued by ${claims.iss}`);
    if (!claims.exp || claims.exp * 1000 < Date.now()) throw new Error('expired');
    if (!claims.sub) throw new Error('no subject');
    return { sub: claims.sub, aud: typeof claims.aud === 'string' ? [claims.aud] : (claims.aud ?? []) };
}
