// The identity provider's endpoints, read from its OpenID Connect discovery document rather than built from its URL:
// each provider lays out its paths its own way.
import { logError } from '../../observability/index.ts';

/** `introspectionEndpoint`: optional in the discovery document. */
export type OidcEndpoints = { jwksUri: URL; tokenEndpoint: string; introspectionEndpoint?: string };

/** Every request of a person waits on the identity provider: one that never answers must fail fast, not hang them. */
export const IDP_TIMEOUT_MS = 5000;

/** Reads the document on first use and keeps it; a failed read is tried again at the next call. */
export function createOidcDiscovery(issuer: string): () => Promise<OidcEndpoints> {
    let pending: Promise<OidcEndpoints> | undefined;

    async function read(): Promise<OidcEndpoints> {
        const response = await fetch(`${issuer.replace(/\/$/, '')}/.well-known/openid-configuration`, { signal: AbortSignal.timeout(IDP_TIMEOUT_MS) });
        if (!response.ok) throw new Error(`discovery document refused (${response.status})`);
        const document = (await response.json()) as {
            issuer?: string;
            jwks_uri?: string;
            token_endpoint?: string;
            introspection_endpoint?: string;
        };
        // A document naming another issuer would make every token check fail later, with a less telling error.
        if (document.issuer !== issuer) throw new Error(`discovery document names issuer ${document.issuer}, not ${issuer}`);
        if (!document.jwks_uri || !document.token_endpoint) throw new Error('discovery document lacks jwks_uri or token_endpoint');
        return { jwksUri: new URL(document.jwks_uri), tokenEndpoint: document.token_endpoint, introspectionEndpoint: document.introspection_endpoint };
    }

    return () => {
        pending ??= read().catch((e: unknown) => {
            pending = undefined;
            logError('oidc.discovery_failed', { issuer, reason: e instanceof Error ? e.message : String(e) });
            throw e;
        });
        return pending;
    };
}

/** Value of a claim named as is, else reached through a dotted path (`realm_access.roles`). */
export function claimAt(payload: Record<string, unknown>, name: string): unknown {
    if (name in payload) return payload[name];
    let value: unknown = payload;
    for (const key of name.split('.')) {
        if (typeof value !== 'object' || value === null) return undefined;
        value = (value as Record<string, unknown>)[key];
    }
    return value;
}
