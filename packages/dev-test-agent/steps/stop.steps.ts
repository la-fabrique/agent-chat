// Stopping a reply while the agent writes it.
import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { FULL_REPLY } from './clients/agent-mock.ts';
import { readReply, type ScenarioWorld } from './world.ts';

Given('Marie has written to the {quoted} agent and its reply is being written', async function (this: ScenarioWorld, title: string) {
    await this.behave(title, 'slow');
    await this.startWriting('Marie', title, 'How many days of leave do I have left?');
});

When('Marie stops the reply', async function (this: ScenarioWorld) {
    await (await this.chat('Marie')).stop(this.conversation);
    if (this.writing) this.reply = await readReply(this.writing.events);
});

Then('the agent stops writing', async function (this: ScenarioWorld) {
    // The agent sees the closed connection a moment after the chat has closed it.
    for (let attempt = 0; attempt < 20; attempt++) {
        if ((await this.runsOf(this.agentOfConversation(this.conversation))).at(-1)?.outcome === 'stopped') return;
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.fail(`the agent kept writing: ${JSON.stringify((await this.runsOf(this.agentOfConversation(this.conversation))).at(-1)?.outcome)}`);
});

Then('Marie does not see the reply as failed', function (this: ScenarioWorld) {
    assert.equal(this.reply?.error, undefined, 'the stopped reply ends on an error');
});

Then('Marie can write again in the conversation', async function (this: ScenarioWorld) {
    await this.behave(this.agentOfConversation(this.conversation), 'reply');
    assert.equal((await this.writeIn('Marie', this.conversation, 'Thanks')).text, FULL_REPLY);
});

Then('the start of the stopped reply stays in the conversation', async function (this: ScenarioWorld) {
    const [question, stopped, thanks] = await (await this.chat('Marie')).messages(this.conversation);
    assert.equal(question?.role, 'user');
    assert.equal(stopped?.role, 'assistant');
    assert.match(stopped?.text ?? '', /^Let me check/);
    assert.equal(thanks?.text, 'Thanks');
});
