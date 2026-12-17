// Checks the token the chat web app (public client) obtains for the person from the identity provider.
import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from 'jose';
import type { TokenVerifier } from '../application/ports.ts';
import { claimAt, type OidcEndpoints } from './oidc-discovery.ts';

/** Checks signature, issuer, expiry and audience: only a token issued for the chat API is accepted. */
export function createOidcTokenVerifier(options: {
    issuer: string;
    audience: string;
    endpoints: () => Promise<OidcEndpoints>;
    /** Claims that name the person and list their groups: their names differ from one provider to another. */
    usernameClaim: string;
    groupsClaim: string;
}): TokenVerifier {
    let jwks: JWTVerifyGetKey | undefined;
    return {
        async verify(token) {
            jwks ??= createRemoteJWKSet((await options.endpoints()).jwksUri);
            const { payload } = await jwtVerify(token, jwks, { issuer: options.issuer, audience: options.audience });
            const claimed = claimAt(payload, options.usernameClaim);
            const username = typeof claimed === 'string' ? claimed : String(payload.sub);
            // A person in no group gets no claim at all.
            const declared = claimAt(payload, options.groupsClaim);
            const groups = Array.isArray(declared) ? declared.filter(group => typeof group === 'string') : [];
            return { person: { username, name: typeof payload.name === 'string' ? payload.name : username }, groups };
        }
    };
}
