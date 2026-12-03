// The list of a person's conversations: their own only, the latest first, titled by the first message.
import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import type { ScenarioWorld } from './world.ts';

const titleOf = async (world: ScenarioWorld, conversationId: string) =>
    (await (await world.chat('Marie')).conversations()).find(c => c.id === conversationId)?.title;

When('Marie opens her conversations', async function (this: ScenarioWorld) {
    this.listed = (await (await this.chat('Marie')).conversations()).map(c => c.id);
});

Then('she sees that conversation', function (this: ScenarioWorld) {
    assert.ok(this.listed.includes(this.conversation));
});

When('Jean opens their conversations', async function (this: ScenarioWorld) {
    this.listed = (await (await this.chat('Jean')).conversations()).map(c => c.id);
});

Then("Jean does not see Marie's conversation", function (this: ScenarioWorld) {
    assert.ok(!this.listed.includes(this.conversation));
});

Given('Marie has two conversations with the {quoted} agent', async function (this: ScenarioWorld, title: string) {
    await this.write('Marie', title, 'How many days of leave do I have left?');
    await this.write('Marie', title, 'When is the next bank holiday?');
});

When('Marie writes in the older one', async function (this: ScenarioWorld) {
    const [older] = this.conversations;
    assert.ok(older);
    await this.writeIn('Marie', older, 'And next year?');
});

Then('that conversation comes first in her conversations', async function (this: ScenarioWorld) {
    const [first] = await (await this.chat('Marie')).conversations();
    assert.equal(first?.id, this.conversations[0]);
});

Then('the conversation is titled {quoted}', async function (this: ScenarioWorld, title: string) {
    assert.equal(await titleOf(this, this.conversation), title);
});

Then('the conversation is still titled {quoted}', async function (this: ScenarioWorld, title: string) {
    assert.equal(await titleOf(this, this.conversation), title);
});
