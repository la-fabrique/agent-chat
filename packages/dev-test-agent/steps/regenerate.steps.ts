// A new reply to the last message, in place of the previous one.
import assert from 'node:assert/strict';
import { Then, When } from '@cucumber/cucumber';
import { FULL_REPLY } from './clients/agent-mock.ts';
import type { ScenarioWorld } from './world.ts';

When('Marie asks for a new reply to her last message', async function (this: ScenarioWorld) {
    const chat = await this.chat('Marie');
    const before = await chat.messages(this.conversation);
    this.previousReply = before.at(-1)?.id;
    assert.ok(this.lastMessage);
    await this.resend('Marie', this.lastMessage, this.conversation);
});

When('Marie asks the {quoted} agent for a new reply to her last message', async function (this: ScenarioWorld, title: string) {
    this.reopened = await (await this.chat('Marie')).messages(this.conversation);
    assert.ok(this.lastMessage);
    await this.resend('Marie', this.lastMessage, this.conversation, title);
});

Then('the reply of the {quoted} agent stays as it was', async function (this: ScenarioWorld, title: string) {
    const replyOf = (messages: typeof this.reopened) => messages.find(m => m.agent === this.agentId(title));
    const before = replyOf(this.reopened);
    assert.ok(before);
    assert.deepEqual(replyOf(await (await this.chat('Marie')).messages(this.conversation)), before);
});

Then('the {quoted} agent writes a new reply to the same message', async function (this: ScenarioWorld, title: string) {
    assert.equal(this.reply?.text, FULL_REPLY);
    const runs = await this.runsOf(title);
    assert.equal(runs.length, 2);
    const [first, again] = runs.map(run => run.messages.at(-1));
    assert.equal(again?.content, this.lastMessage?.text);
    // A new id: an agent that keeps its own history would take the id it already answered as nothing new to answer.
    assert.notEqual(again?.id, first?.id);
    const kept = await (await this.chat('Marie')).messages(this.conversation);
    assert.equal(kept[0]?.id, this.lastMessage?.id);
});

Then('Marie can ask for a new reply to her last message', async function (this: ScenarioWorld) {
    assert.ok(this.lastMessage);
    const reply = await this.resend('Marie', this.lastMessage, this.conversation);
    assert.ok(
        reply.events.some(e => e.type === 'RUN_STARTED'),
        `the new reply was refused: ${reply.error}`
    );
});

Then('the conversation keeps only the new reply to that message', async function (this: ScenarioWorld) {
    const messages = await (await this.chat('Marie')).messages(this.conversation);
    assert.deepEqual(
        messages.map(m => m.role),
        ['user', 'assistant']
    );
    assert.notEqual(messages[1]?.id, this.previousReply);
});

Then('the {quoted} agent no longer receives the previous reply with the next messages', async function (this: ScenarioWorld, title: string) {
    await this.writeIn('Marie', this.conversation, 'And next year?');
    const received = (await this.runsOf(title)).at(-1)?.messages ?? [];
    assert.equal(received.length, 3);
    assert.ok(!received.some(m => m.id === this.previousReply), 'the agent received the previous reply');
});
