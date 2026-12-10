// Contract between the chat's web app and its API: the signed-in person's links to other apps.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { AppLinks } from '../application/app-links.ts';

type CallerLike = { groups: string[] };

export function registerAppLinkRoutes(app: FastifyInstance, appLinks: AppLinks, authenticate: (req: FastifyRequest) => Promise<CallerLike>): void {
    app.get('/api/me/app-links', async req => appLinks.of(await authenticate(req)));
}
