// Signs a person in the way the chat's web app does (authorization code with PKCE, public client): the realm grants
// no password shortcut, so the test fills in Keycloak's login form like a browser would. A service account gets its
// token by the client credentials grant, as a pipeline would.
import { createHash, randomBytes } from 'node:crypto';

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
