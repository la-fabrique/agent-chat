import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createPreferences } from '../src/preferences/application/preferences.ts';
import { parsePreferences } from '../src/preferences/domain/preferences.ts';
import { inMemoryPreferences } from './in-memory-stores.ts';

const marie = { person: { username: 'marie', name: 'Marie' } };
const jean = { person: { username: 'jean', name: 'Jean' } };

describe('preferences', () => {
    it('waits for the person to send what they dictated until they choose otherwise', async () => {
        assert.deepEqual(await createPreferences({ store: inMemoryPreferences() }).read(marie), { sendWhenDictationStops: false });
    });
    it("keeps the person's choice for their next session", async () => {
        const store = inMemoryPreferences();
        await createPreferences({ store }).change(marie, { sendWhenDictationStops: true });
        assert.deepEqual(await createPreferences({ store }).read(marie), { sendWhenDictationStops: true });
    });
    it("leaves another person's choice as it was", async () => {
        const preferences = createPreferences({ store: inMemoryPreferences() });
        await preferences.change(marie, { sendWhenDictationStops: true });
        assert.deepEqual(await preferences.read(jean), { sendWhenDictationStops: false });
    });
    it('refuses a choice that is missing or not a yes or no', async () => {
        for (const body of [undefined, null, {}, { sendWhenDictationStops: 'yes' }])
            assert.throws(() => parsePreferences(body), { code: 'invalid_preferences' });
    });
});
