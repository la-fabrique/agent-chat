// A reply that goes on while the person's connection is down.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Given, Then, When } from '@cucumber/cucumber';
import { SLOW_REPLY } from './clients/agent-mock.ts';
import { readReply, type ScenarioWorld } from './world.ts';

Given(
    'Marie has written to the {quoted} and {quoted} agents and their replies are being written',
    async function (this: ScenarioWorld, first: string, second: string) {
        const conversationId = randomUUID();
        await this.hold('Marie', conversationId, [first, second]);
        for (const title of [first, second]) await this.behave(title, 'slow');
        await this.startWritingIn('Marie', conversationId, 'How much does a week of unpaid leave cost me?', [first, second]);
    }
);

When("Marie's connection drops and comes back", async function (this: ScenarioWorld) {
    const chat = await this.chat('Marie');
    for (const { connection } of this.writings.values()) connection.abort();
    for (const title of this.writings.keys()) {
        const events = await chat.follow(this.conversation, this.agentId(title));
        assert.ok(events, `the reply of the "${title}" agent in progress was not found again`);
        this.reply = await readReply(events);
        this.replies.set(title, this.reply);
    }
});

Then('she sees the whole reply of the {quoted} agent', async function (this: ScenarioWorld, _title: string) {
    assert.equal(this.reply?.text, SLOW_REPLY);
    assert.equal(this.reply?.events.at(-1)?.type, 'RUN_FINISHED');
    const reply = (await (await this.chat('Marie')).messages(this.conversation)).at(-1);
    assert.equal(reply?.text, SLOW_REPLY);
});

Then('she sees the whole replies of the {quoted} and {quoted} agents', async function (this: ScenarioWorld, first: string, second: string) {
    const stored = await (await this.chat('Marie')).messages(this.conversation);
    for (const title of [first, second]) {
        assert.equal(this.replies.get(title)?.text, SLOW_REPLY);
        assert.equal(this.replies.get(title)?.events.at(-1)?.type, 'RUN_FINISHED');
        assert.equal(stored.find(m => m.agent === this.agentId(title))?.text, SLOW_REPLY);
    }
});
