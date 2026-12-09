// Use cases of a person's preferences: each person reads and changes their own only.
import { DEFAULT_PREFERENCES, type Preferences } from '../domain/preferences.ts';
import type { PreferenceStore } from './ports.ts';

type CallerLike = { person: { username: string } };

export type PreferencesOf = ReturnType<typeof createPreferences>;

export function createPreferences(deps: { store: PreferenceStore }) {
    const { store } = deps;

    async function read(caller: CallerLike): Promise<Preferences> {
        return (await store.find(caller.person.username)) ?? DEFAULT_PREFERENCES;
    }

    async function change(caller: CallerLike, preferences: Preferences): Promise<Preferences> {
        await store.save(caller.person.username, preferences);
        return preferences;
    }

    return { read, change };
}
