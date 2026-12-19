// Adding an agent to a conversation under way, and seeing which agents a conversation holds.
import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import type { ScenarioWorld } from './world.ts';

When('Marie adds the {quoted} agent to that conversation', async function (this: ScenarioWorld, title: string) {
    await this.hold('Marie', this.conversation, [title]);
});

Given('Marie has added the {quoted} agent to that conversation', async function (this: ScenarioWorld, title: string) {
    await this.hold('Marie', this.conversation, [title]);
});

When('Jean tries to add the {quoted} agent to that conversation', async function (this: ScenarioWorld, title: string) {
    const jean = await this.chat('Jean');
    await this.attempt(() => jean.addAgent(this.conversation, this.agentId(title)));
    this.reply = { events: [], text: '', error: this.refusal };
});

Then('she sees that the conversation holds the {quoted} and {quoted} agents', async function (this: ScenarioWorld, first: string, second: string) {
    const { agents } = await (await this.chat('Marie')).conversation(this.conversation);
    assert.deepEqual(
        agents.map(a => a.name),
        [first, second]
    );
});
