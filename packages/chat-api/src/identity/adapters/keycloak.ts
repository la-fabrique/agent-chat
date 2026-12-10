// Keycloak checks the token the chat web app (public client) obtains for the person.
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { TokenVerifier } from '../application/ports.ts';

/** Checks signature, issuer, expiry and audience: only a token issued for the chat API is accepted. */
export function createKeycloakVerifier(options: { issuer: string; audience: string }): TokenVerifier {
    const jwks = createRemoteJWKSet(new URL(`${options.issuer}/protocol/openid-connect/certs`));
    return {
        async verify(token) {
            const { payload } = await jwtVerify(token, jwks, { issuer: options.issuer, audience: options.audience });
            const username = typeof payload.preferred_username === 'string' ? payload.preferred_username : String(payload.sub);
            // A person in no group gets no claim at all.
            const groups = Array.isArray(payload.groups) ? payload.groups.filter(group => typeof group === 'string') : [];
            return { person: { username, name: typeof payload.name === 'string' ? payload.name : username }, groups };
        }
    };
}
