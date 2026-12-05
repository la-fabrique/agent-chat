// Questions the agent asks Marie before it acts, and her answers.
import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { AFTER_ANSWER } from './clients/agent-mock.ts';
import type { StoredMessage } from './clients/chat-api.ts';
import type { ScenarioWorld } from './world.ts';

const BOOKING = { question: 'Book leave from Dec 12 to Dec 16?', choices: ['Confirm', 'Cancel'] };

async function questionOf(world: ScenarioWorld): Promise<StoredMessage> {
    // The agent may ask again in its reply to a new message: the question of the scenario is the first one.
    const question = (await (await world.chat('Marie')).messages(world.conversation)).find(m => m.question);
    assert.ok(question, 'the conversation has no question of the agent');
    return question;
}

async function ask(world: ScenarioWorld, title: string, question: string, choices: string[]): Promise<void> {
    await world.behave(title, 'ask', { question, choices });
    await world.write('Marie', title, 'Book me the week of the 12th');
}

async function answer(world: ScenarioWorld, choice: string): Promise<void> {
    await world.answer('Marie', world.conversation, (await questionOf(world)).id, choice);
}

Given(
    'the {quoted} agent asks {quoted} with the choices {quoted} and {quoted}',
    async function (this: ScenarioWorld, title: string, question: string, first: string, second: string) {
        await this.behave(title, 'ask', { question, choices: [first, second] });
    }
);

Given(
    'the {quoted} agent has asked Marie {quoted} with the choices {quoted} and {quoted}',
    async function (this: ScenarioWorld, title: string, question: string, first: string, second: string) {
        await ask(this, title, question, [first, second]);
    }
);

Given('Marie has answered {quoted} to the question of the {quoted} agent', async function (this: ScenarioWorld, choice: string, title: string) {
    await ask(this, title, BOOKING.question, BOOKING.choices);
    await answer(this, choice);
    assert.equal(this.reply?.error, undefined);
});

When('Marie answers {quoted}', async function (this: ScenarioWorld, choice: string) {
    await answer(this, choice);
});

Then('the {quoted} agent can ask Marie a question', async function (this: ScenarioWorld, title: string) {
    const run = (await this.runsOf(title)).at(-1);
    assert.deepEqual(
        run?.tools.map(t => t.name),
        ['ask_person']
    );
});

Then(
    'Marie sees the question {quoted} with the choices {quoted} and {quoted}',
    async function (this: ScenarioWorld, question: string, first: string, second: string) {
        const asked = await questionOf(this);
        assert.equal(asked.text, question);
        assert.deepEqual(asked.question, { choices: [first, second] });
    }
);

Then('Marie sees the question {quoted} with her answer {quoted}', async function (this: ScenarioWorld, question: string, choice: string) {
    const asked = await questionOf(this);
    assert.equal(asked.text, question);
    assert.equal(asked.question?.answer, choice);
});

Then('the {quoted} agent receives the answer {quoted}', async function (this: ScenarioWorld, title: string, choice: string) {
    const last = (await this.runsOf(title)).at(-1)?.messages.at(-1);
    assert.equal(last?.role, 'tool');
    assert.equal(last?.content, choice);
});

Then('the {quoted} agent goes on with its reply', function (this: ScenarioWorld, _title: string) {
    assert.equal(this.reply?.error, undefined);
    assert.equal(this.reply?.text, AFTER_ANSWER);
});

Then('Marie can no longer answer the question', async function (this: ScenarioWorld) {
    const asked = await questionOf(this);
    const choice = asked.question?.choices[0] ?? '';
    await this.answer('Marie', this.conversation, asked.id, choice);
    assert.equal(this.reply?.error, 'question_answered');
});

Then('she is told the question is already answered', function (this: ScenarioWorld) {
    assert.equal(this.reply?.error, 'question_answered');
});

Then('she is told the answer is not one of the choices', function (this: ScenarioWorld) {
    assert.equal(this.reply?.error, 'not_a_choice');
});

Then('the {quoted} agent is told Marie did not answer its question', async function (this: ScenarioWorld, title: string) {
    const asked = await questionOf(this);
    const messages = (await this.runsOf(title)).at(-1)?.messages ?? [];
    // The agent knows the question by its own call, carried by the message the chat keeps the question under.
    const call = messages.find(m => m.id === asked.id)?.toolCalls?.[0]?.id;
    const result = messages.find(m => m.role === 'tool' && m.toolCallId === call);
    assert.ok(result, 'the agent got no result for its question');
    assert.ok(!asked.question?.choices.includes(result.content ?? ''), 'the agent got a choice as the result');
    assert.equal(messages.at(-1)?.role, 'user');
});
