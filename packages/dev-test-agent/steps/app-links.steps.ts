// Links to the company's other apps: each person sees those meant for their groups. The stack's links file offers
// the "Intranet" to everyone and the "HR portal" to the "hr" group.
import assert from 'node:assert/strict';
import { Then, When } from '@cucumber/cucumber';
import type { ScenarioWorld } from './world.ts';

/** Names of the links the person sees, as shown without a translation. */
async function otherApps(world: ScenarioWorld): Promise<string[]> {
    assert.ok(world.person, 'no one signed in');
    return (await (await world.chat(world.person)).appLinks()).map(link => link.label.fallback ?? link.label.key);
}

When('Paul signs in to the chat', async function (this: ScenarioWorld) {
    await this.chat('Paul');
});

Then('she sees the other apps {quoted} and {quoted}', async function (this: ScenarioWorld, first: string, second: string) {
    assert.deepEqual(await otherApps(this), [first, second]);
});

Then('he sees the other app {quoted} only', async function (this: ScenarioWorld, name: string) {
    assert.deepEqual(await otherApps(this), [name]);
});
