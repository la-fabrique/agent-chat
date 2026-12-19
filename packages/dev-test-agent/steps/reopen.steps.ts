// Reopening a conversation from an earlier session.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Given, Then, When } from '@cucumber/cucumber';
import { FULL_REPLY } from './clients/agent-mock.ts';
import type { ScenarioWorld } from './world.ts';

Given('Marie had a conversation with the {quoted} agent in an earlier session', async function (this: ScenarioWorld, title: string) {
    assert.equal((await this.write('Marie', title, 'How many days of leave do I have left?')).text, FULL_REPLY);
    this.signOut('Marie');
});

Given(
    'Marie had a conversation with the {quoted} and {quoted} agents in an earlier session',
    async function (this: ScenarioWorld, first: string, second: string) {
        const conversationId = randomUUID();
        await this.hold('Marie', conversationId, [first, second]);
        await this.writeTo('Marie', conversationId, 'How many days of leave do I have left?', [first, second]);
        for (const title of [first, second]) assert.equal(this.replies.get(title)?.text, FULL_REPLY);
        this.signOut('Marie');
    }
);

When('Marie reopens that conversation', async function (this: ScenarioWorld) {
    this.reopened = await (await this.chat('Marie')).messages(this.conversation);
});

Then("she sees its messages and the agent's replies", function (this: ScenarioWorld) {
    assert.deepEqual(
        this.reopened.map(m => [m.role, m.text]),
        [
            ['user', 'How many days of leave do I have left?'],
            ['assistant', FULL_REPLY]
        ]
    );
});

Then('she can write to the {quoted} agent in it', async function (this: ScenarioWorld, _title: string) {
    assert.equal((await this.writeIn('Marie', this.conversation, 'And next year?')).text, FULL_REPLY);
});

When("Jean tries to open Marie's conversation", async function (this: ScenarioWorld) {
    const jean = await this.chat('Jean');
    await this.attempt(() => jean.messages(this.conversation));
});
