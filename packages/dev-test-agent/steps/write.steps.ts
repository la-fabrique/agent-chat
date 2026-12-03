// Writing to an agent: a removed or unreachable agent, the reply as it grows, the agent's errors.
import assert from 'node:assert/strict';
import { Given, Then } from '@cucumber/cucumber';
import type { ScenarioWorld } from './world.ts';

Given('the {quoted} agent is no longer offered', async function (this: ScenarioWorld, title: string) {
    await this.undeploy(title);
});

Then('she is told the agent is no longer available', function (this: ScenarioWorld) {
    assert.equal(this.reply?.error, 'agent_not_offered');
});

Then('she is told the agent cannot be reached', function (this: ScenarioWorld) {
    assert.equal(this.reply?.error, 'agent_unreachable');
});

Then('she sees the reply grow as the agent writes it', function (this: ScenarioWorld) {
    const pieces = this.reply?.events.filter(e => e.type === 'TEXT_MESSAGE_CONTENT') ?? [];
    assert.ok(pieces.length > 1, `the reply came in ${pieces.length} piece(s)`);
});

Given('the {quoted} agent fails while replying', async function (this: ScenarioWorld, title: string) {
    await this.behave(title, 'fail');
});

Given('the link between the chat and the {quoted} agent is cut while it replies', async function (this: ScenarioWorld, title: string) {
    await this.behave(title, 'cut');
});

Then('she sees in the conversation that the agent failed', async function (this: ScenarioWorld) {
    assert.equal(this.reply?.events.at(-1)?.type, 'RUN_ERROR');
    // What the agent wrote before failing stays in the conversation.
    const reply = (await (await this.chat('Marie')).messages(this.conversation)).at(-1);
    assert.equal(reply?.role, 'assistant');
    assert.match(reply?.text ?? '', /^Let me check/);
});
