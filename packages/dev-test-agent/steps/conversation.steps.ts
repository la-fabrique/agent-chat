// Phrases shared by the features of the chat: signing in, the agents offered, writing in a conversation.
import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { FULL_REPLY, saidTo } from './clients/agent-mock.ts';
import type { ScenarioWorld } from './world.ts';

const FIRST_MESSAGE = 'How many days of leave do I have left?';

Given('Marie is signed in to the chat', async function (this: ScenarioWorld) {
    this.person = 'Marie';
    await this.chat('Marie');
});

When('{word} signs in to the chat', async function (this: ScenarioWorld, person: string) {
    this.person = person;
    await this.chat(person);
});

Given('the {quoted} agent is declared and deployed', async function (this: ScenarioWorld, title: string) {
    await this.declareAgent(title, { deployed: 'ready' });
});

Given('the {quoted} agent is declared and deployed and requires a fixed token', async function (this: ScenarioWorld, title: string) {
    await this.declareAgent(title, { deployed: 'ready', fixedToken: 'stored' });
});

Given('the {quoted} agent is declared and deployed and requires a fixed token that is missing', async function (this: ScenarioWorld, title: string) {
    await this.declareAgent(title, { deployed: 'ready', fixedToken: 'missing' });
});

Given('{word} has a conversation with the {quoted} agent', async function (this: ScenarioWorld, person: string, title: string) {
    assert.equal((await this.write(person, title, FIRST_MESSAGE)).text, FULL_REPLY);
});

Given('Marie has a conversation titled {quoted}', async function (this: ScenarioWorld, text: string) {
    assert.equal((await this.write('Marie', 'Leave', text)).text, FULL_REPLY);
});

When('{word} writes {quoted} to the {quoted} agent', async function (this: ScenarioWorld, person: string, text: string, title: string) {
    await this.write(person, title, text);
});

When('Marie writes {quoted} in that conversation', async function (this: ScenarioWorld, text: string) {
    await this.writeIn('Marie', this.conversation, text);
});

Then('the {quoted} agent replies in a new conversation', async function (this: ScenarioWorld, title: string) {
    assert.equal(this.reply?.error, undefined);
    assert.equal(this.reply?.text, FULL_REPLY);
    const listed = (await (await this.chat('Marie')).conversations()).find(c => c.id === this.conversation);
    assert.deepEqual(
        listed?.agents.map(a => a.agent),
        [this.agentId(title)]
    );
});

Then('the {quoted} agent receives the earlier messages of the conversation with the new one', async function (this: ScenarioWorld, title: string) {
    const stored = await (await this.chat('Marie')).messages(this.conversation);
    const received = (await this.runsOf(title)).at(-1)?.messages ?? [];
    const asked = stored.slice(0, stored.findLastIndex(m => m.role === 'user') + 1);
    assert.ok(asked.length >= 3, `the conversation should hold earlier messages: ${JSON.stringify(stored)}`);
    // What the agent did not take part in reaches it quoted in the message it answers, in the same order.
    assert.deepEqual(
        saidTo(received),
        asked.map(m => m.text)
    );
    assert.equal(received.at(-1)?.role, 'user');
});

Then('the conversation is unknown to Jean', function (this: ScenarioWorld) {
    assert.equal(this.refusal, 'unknown_conversation');
});
