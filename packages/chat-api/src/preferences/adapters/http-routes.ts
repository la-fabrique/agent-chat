// Contract between the chat's web app and its API: the signed-in person's preferences, read when the web app starts.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { PreferencesOf } from '../application/preferences.ts';
import { parsePreferences } from '../domain/preferences.ts';

type CallerLike = { person: { username: string } };

export function registerPreferenceRoutes(app: FastifyInstance, preferences: PreferencesOf, authenticate: (req: FastifyRequest) => Promise<CallerLike>): void {
    app.get('/api/me/preferences', async req => preferences.read(await authenticate(req)));
    app.put('/api/me/preferences', async req => preferences.change(await authenticate(req), parsePreferences(req.body)));
}
