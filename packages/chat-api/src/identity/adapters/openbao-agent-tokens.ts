// Fixed agent tokens, read from OpenBao at agent-tokens/<agent> on every call: a changed token applies at once.
// The chat API signs in to the vault with its service account token from the identity provider (JWT auth), asked
// for the vault's scope: only that token carries the vault's audience, so a token presented to an agent cannot open the vault.
import { logError } from '../../observability/index.ts';
import type { AgentTokenVault, ServiceAccount } from '../application/ports.ts';

export const VAULT_SCOPE = 'openbao';
const EXPIRY_MARGIN_S = 30;

type Session = { token: string; expiresAt: number };

export function createOpenBaoAgentTokens(options: { url: string; role: string; serviceAccount: ServiceAccount }): AgentTokenVault {
    let session: Session | undefined;

    async function signIn(): Promise<Session> {
        const jwt = await options.serviceAccount.token(VAULT_SCOPE);
        const response = await fetch(`${options.url}/v1/auth/jwt/login`, { method: 'POST', body: JSON.stringify({ role: options.role, jwt }) });
        if (!response.ok) throw new Error(`vault sign-in refused (${response.status})`);
        const { auth } = (await response.json()) as { auth: { client_token: string; lease_duration: number } };
        return { token: auth.client_token, expiresAt: Date.now() + (auth.lease_duration - EXPIRY_MARGIN_S) * 1000 };
    }

    async function vaultToken(): Promise<string> {
        if (!session || session.expiresAt <= Date.now()) session = await signIn();
        return session.token;
    }

    async function read(agent: string): Promise<string | undefined> {
        const response = await fetch(`${options.url}/v1/agent-tokens/${encodeURIComponent(agent)}`, { headers: { 'x-vault-token': await vaultToken() } });
        if (response.status === 404) return undefined;
        if (!response.ok) throw new Error(`vault refused agent-tokens/${agent} (${response.status})`);
        const { data } = (await response.json()) as { data?: { token?: unknown } };
        return typeof data?.token === 'string' && data.token ? data.token : undefined;
    }

    return {
        fixedToken: agent =>
            read(agent).catch((e: unknown) => {
                logError('vault.read_failed', { agent, reason: e instanceof Error ? e.message : String(e) });
                throw e;
            })
    };
}
