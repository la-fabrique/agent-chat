// A reply that goes on while the person's connection is down.
import assert from 'node:assert/strict';
import { Then, When } from '@cucumber/cucumber';
import { SLOW_REPLY } from './clients/agent-mock.ts';
import { readReply, type ScenarioWorld } from './world.ts';

When("Marie's connection drops and comes back", async function (this: ScenarioWorld) {
    this.writing?.connection.abort();
    const events = await (await this.chat('Marie')).follow(this.conversation);
    assert.ok(events, 'the reply in progress was not found again');
    this.reply = await readReply(events);
});

Then('she sees the whole reply of the {quoted} agent', async function (this: ScenarioWorld, _title: string) {
    assert.equal(this.reply?.text, SLOW_REPLY);
    assert.equal(this.reply?.events.at(-1)?.type, 'RUN_FINISHED');
    const reply = (await (await this.chat('Marie')).messages(this.conversation)).at(-1);
    assert.equal(reply?.text, SLOW_REPLY);
});
