// Opening a conversation: an agent that declares an opening message speaks first, in Marie's language, and the
// opening message stays hidden from her.
import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { FULL_REPLY } from './clients/agent-mock.ts';
import type { ScenarioWorld } from './world.ts';

const OPENING_MESSAGE = 'Greet the user.';
const MARIES_MESSAGE = 'How many days of leave do I have left?';

/** What the agent receives to open the conversation: its opening message and the person's language. */
const openingFor = (declared: string, language: string) => `${declared}\n\nThe user's language is: ${language}`;

Given('the {quoted} agent is declared and deployed with the opening message {quoted}', async function (this: ScenarioWorld, title: string, opening: string) {
    await this.declareAgent(title, { deployed: 'ready', openingMessage: opening });
});

Given('Marie was greeted by the {quoted} agent', async function (this: ScenarioWorld, title: string) {
    await this.declareAgent(title, { deployed: 'ready', openingMessage: OPENING_MESSAGE });
    assert.equal((await this.open('Marie', title)).text, FULL_REPLY);
});

Given("Marie's browser is in French", async function (this: ScenarioWorld) {
    (await this.chat('Marie')).language = 'fr';
});

When('Marie opens a new conversation with the {quoted} agent', async function (this: ScenarioWorld, title: string) {
    await this.open('Marie', title);
});

When('Marie opens that conversation again', async function (this: ScenarioWorld) {
    await this.open('Marie', this.agentOfConversation(this.conversation), this.conversation);
});

Then(
    "the {quoted} agent receives only its opening message, with Marie's language {quoted}",
    async function (this: ScenarioWorld, title: string, language: string) {
        const runs = await this.runsOf(title);
        assert.equal(runs.length, 1);
        assert.deepEqual(
            runs[0]?.messages.map(m => [m.role, m.content]),
            [['user', openingFor(OPENING_MESSAGE, language)]]
        );
    }
);

Then('Marie sees the reply of the {quoted} agent as the first message of the conversation', async function (this: ScenarioWorld, _title: string) {
    const messages = await (await this.chat('Marie')).messages(this.conversation);
    assert.deepEqual(
        messages.map(m => [m.role, m.text]),
        [['assistant', FULL_REPLY]]
    );
});

Then('the {quoted} agent receives nothing', async function (this: ScenarioWorld, title: string) {
    assert.deepEqual(await this.runsOf(title), []);
});

Then('the {quoted} agent receives its opening message only once', async function (this: ScenarioWorld, title: string) {
    assert.equal((await this.runsOf(title)).length, 1);
});

Then('she sees the greeting, her message and the reply of the agent', function (this: ScenarioWorld) {
    assert.deepEqual(
        this.reopened.map(m => [m.role, m.text]),
        [
            ['assistant', FULL_REPLY],
            ['user', MARIES_MESSAGE],
            ['assistant', FULL_REPLY]
        ]
    );
});

Then("the {quoted} agent receives its opening message, its greeting and Marie's message", async function (this: ScenarioWorld, title: string) {
    const received = (await this.runsOf(title)).at(-1)?.messages ?? [];
    assert.deepEqual(
        received.map(m => [m.role, m.content]),
        [
            // A browser that states no language is spoken to in English.
            ['user', openingFor(OPENING_MESSAGE, 'en')],
            ['assistant', FULL_REPLY],
            ['user', MARIES_MESSAGE]
        ]
    );
});

Then('she does not see that conversation', function (this: ScenarioWorld) {
    assert.ok(!this.listed.includes(this.conversation));
});
