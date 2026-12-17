// The chat API's account at the identity provider (confidential client): its own tokens by the client credentials
// grant, and a person's token exchanged on their behalf (standard token exchange, RFC 8693).
import { logError } from '../../observability/index.ts';
import type { ServiceAccount } from '../application/ports.ts';
import { IDP_TIMEOUT_MS, type OidcEndpoints } from './oidc-discovery.ts';

/** Seconds kept before expiry, so that a token never expires on its way to the agent or the vault. */
const EXPIRY_MARGIN_S = 30;

type Cached = { token: string; expiresAt: number };

export function createOidcServiceAccount(options: { endpoints: () => Promise<OidcEndpoints>; clientId: string; clientSecret: string }): ServiceAccount {
    const endpoint = async () => (await options.endpoints()).tokenEndpoint;
    const cache = new Map<string, Cached>();

    async function request(scope: string | undefined): Promise<Cached> {
        const form = new URLSearchParams({ grant_type: 'client_credentials', client_id: options.clientId, client_secret: options.clientSecret });
        if (scope) form.set('scope', scope);
        const response = await fetch(await endpoint(), { method: 'POST', body: form, signal: AbortSignal.timeout(IDP_TIMEOUT_MS) });
        if (!response.ok) throw new Error(`service account token refused (${response.status})`);
        const body = (await response.json()) as { access_token: string; expires_in: number };
        return { token: body.access_token, expiresAt: Date.now() + (body.expires_in - EXPIRY_MARGIN_S) * 1000 };
    }

    async function exchange(personToken: string, scope: string): Promise<string> {
        const form = new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
            client_id: options.clientId,
            client_secret: options.clientSecret,
            subject_token: personToken,
            subject_token_type: 'urn:ietf:params:oauth:token-type:access_token',
            requested_token_type: 'urn:ietf:params:oauth:token-type:access_token',
            scope
        });
        const response = await fetch(await endpoint(), { method: 'POST', body: form, signal: AbortSignal.timeout(IDP_TIMEOUT_MS) });
        if (!response.ok) throw new Error(`token exchange refused (${response.status})`);
        return ((await response.json()) as { access_token: string }).access_token;
    }

    return {
        async exchange(personToken, scope) {
            return exchange(personToken, scope).catch((e: unknown) => {
                logError('service_account.exchange_failed', { scope, reason: e instanceof Error ? e.message : String(e) });
                throw e;
            });
        },
        async token(scope) {
            const key = scope ?? '';
            const cached = cache.get(key);
            if (cached && cached.expiresAt > Date.now()) return cached.token;
            const fresh = await request(scope).catch((e: unknown) => {
                logError('service_account.token_failed', { scope, reason: e instanceof Error ? e.message : String(e) });
                throw e;
            });
            cache.set(key, fresh);
            return fresh.token;
        }
    };
}
