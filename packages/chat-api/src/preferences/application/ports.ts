import type { Preferences } from '../domain/preferences.ts';

export interface PreferenceStore {
    /** The person's preferences; undefined when they never chose. */
    find(owner: string): Promise<Preferences | undefined>;
    save(owner: string, preferences: Preferences): Promise<void>;
}
