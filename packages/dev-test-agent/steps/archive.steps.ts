// Archiving a conversation, which leaves the list without being deleted.
import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import type { ScenarioWorld } from './world.ts';

const listed = async (world: ScenarioWorld, archived: boolean) => (await (await world.chat('Marie')).conversations(archived)).map(c => c.id);

When('Marie archives it', async function (this: ScenarioWorld) {
    await (await this.chat('Marie')).archive(this.conversation);
});

Given('Marie has archived a conversation with the {quoted} agent', async function (this: ScenarioWorld, title: string) {
    await this.write('Marie', title, 'How many days of leave do I have left?');
    await (await this.chat('Marie')).archive(this.conversation);
});

Then('she no longer sees it in her conversations', async function (this: ScenarioWorld) {
    assert.ok(!(await listed(this, false)).includes(this.conversation));
});

Then('she finds it among her archived conversations', async function (this: ScenarioWorld) {
    assert.ok((await listed(this, true)).includes(this.conversation));
});

Then('she sees it again in her conversations', async function (this: ScenarioWorld) {
    assert.ok((await listed(this, false)).includes(this.conversation));
});

When("Jean tries to archive Marie's conversation", async function (this: ScenarioWorld) {
    const jean = await this.chat('Jean');
    await this.attempt(() => jean.archive(this.conversation));
});
