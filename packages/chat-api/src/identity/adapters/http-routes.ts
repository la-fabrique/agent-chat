// Route of the signed-in person, and authentication of each request by its token (Authorization header).
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Identity } from '../application/identity.ts';
import type { Caller } from '../domain/caller.ts';

/** Person of the request; ChatError not_signed_in without a valid token. */
export const callerOf = (identity: Identity, req: FastifyRequest): Promise<Caller> => identity.authenticate(req.headers.authorization);

export function registerIdentityRoutes(app: FastifyInstance, identity: Identity): void {
    app.get('/api/me', async req => (await callerOf(identity, req)).person);
}
