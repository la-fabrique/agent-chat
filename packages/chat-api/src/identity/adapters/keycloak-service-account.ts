// The chat API's account at Keycloak (confidential client, client credentials grant).
import { log } from '../../observability/index.ts';
import type { ServiceAccount } from '../application/ports.ts';

/** Seconds kept before expiry, so that a token never expires on its way to the agent or the vault. */
const EXPIRY_MARGIN_S = 30;

type Cached = { token: string; expiresAt: number };

export function createKeycloakServiceAccount(options: { issuer: string; clientId: string; clientSecret: string }): ServiceAccount {
    const endpoint = `${options.issuer}/protocol/openid-connect/token`;
    const cache = new Map<string, Cached>();

    async function request(scope: string | undefined): Promise<Cached> {
        const form = new URLSearchParams({ grant_type: 'client_credentials', client_id: options.clientId, client_secret: options.clientSecret });
        if (scope) form.set('scope', scope);
        const response = await fetch(endpoint, { method: 'POST', body: form });
        if (!response.ok) throw new Error(`service account token refused (${response.status})`);
        const body = (await response.json()) as { access_token: string; expires_in: number };
        return { token: body.access_token, expiresAt: Date.now() + (body.expires_in - EXPIRY_MARGIN_S) * 1000 };
    }

    return {
        async token(scope) {
            const key = scope ?? '';
            const cached = cache.get(key);
            if (cached && cached.expiresAt > Date.now()) return cached.token;
            const fresh = await request(scope).catch((e: unknown) => {
                log('service_account.token_failed', { scope, reason: e instanceof Error ? e.message : String(e) });
                throw e;
            });
            cache.set(key, fresh);
            return fresh.token;
        }
    };
}
