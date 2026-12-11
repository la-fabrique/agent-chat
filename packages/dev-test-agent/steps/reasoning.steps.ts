// What the agent thinks before it replies, as the chat keeps it. Opening and folding a reasoning happen in the browser
// only: the chat keeps no such state, which is what these steps check through the API.
import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { AFTER_REASONING, type Behaviour } from './clients/agent-mock.ts';
import type { StoredMessage, StoredReasoning } from './clients/chat-api.ts';
import type { ScenarioWorld } from './world.ts';

async function stored(world: ScenarioWorld): Promise<StoredMessage[]> {
    return (await world.chat('Marie')).messages(world.conversation);
}

function reasoningIn(messages: StoredMessage[]): StoredReasoning {
    const reasoning = messages.find(m => m.reasoning)?.reasoning;
    assert.ok(reasoning, `no reasoning in ${JSON.stringify(messages)}`);
    return reasoning;
}

const behaviours: [string, Behaviour][] = [
    ['the {quoted} agent thinks before it replies', 'think'],
    ['the {quoted} agent thinks slowly', 'think-slowly'],
    ['the {quoted} agent thinks unreadably before it replies', 'think-unreadably']
];
for (const [phrase, behaviour] of behaviours) {
    Given(phrase, async function (this: ScenarioWorld, title: string) {
        await this.behave(title, behaviour);
    });
}

Given('the {quoted} agent has thought in its reply to Marie', async function (this: ScenarioWorld, title: string) {
    await this.behave(title, 'think');
    assert.equal((await this.write('Marie', title, 'Can I take three weeks off in August?')).text, AFTER_REASONING);
});

async function writeUntilThinking(this: ScenarioWorld, text: string, title: string): Promise<void> {
    await this.startWriting('Marie', title, text, event => event.type === 'REASONING_MESSAGE_CONTENT');
}
Given('Marie has written {quoted} to the {quoted} agent, which thinks', writeUntilThinking);
When('Marie writes {quoted} to the {quoted} agent, which thinks', writeUntilThinking);

When('Marie opens the reasoning of the agent', async function (this: ScenarioWorld) {
    this.reopened = await stored(this);
    reasoningIn(this.reopened);
});

Then('Marie sees the reasoning of the agent done, before the reply of the {quoted} agent', async function (this: ScenarioWorld, _title: string) {
    const messages = await stored(this);
    assert.equal(reasoningIn(messages).ended, true, `the reasoning is not done: ${JSON.stringify(messages)}`);
    const reasoning = messages.findIndex(m => m.reasoning);
    const reply = messages.findIndex(m => m.text === AFTER_REASONING);
    assert.ok(reasoning !== -1 && reasoning < reply, `the reasoning does not come before the reply: ${JSON.stringify(messages)}`);
});

Then('Marie sees the reasoning of the agent done', async function (this: ScenarioWorld) {
    const reasoning = reasoningIn(await stored(this));
    assert.equal(reasoning.ended, true, `the reasoning is not done: ${JSON.stringify(reasoning)}`);
});

// The chat relays the agent's first thought before it keeps it.
Then('Marie sees the agent thinking', async function (this: ScenarioWorld) {
    for (let attempt = 0; attempt < 20; attempt++) {
        const reasoning = (await stored(this)).find(m => m.reasoning)?.reasoning;
        if (reasoning) {
            assert.equal(reasoning.ended, undefined, `the agent no longer thinks: ${JSON.stringify(reasoning)}`);
            return;
        }
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.fail('the agent is not seen thinking');
});

Then('Marie sees no reasoning in the conversation', async function (this: ScenarioWorld) {
    assert.deepEqual(
        (await stored(this)).filter(m => m.reasoning),
        []
    );
});

Then('she reads {quoted}', function (this: ScenarioWorld, text: string) {
    assert.equal(reasoningIn(this.reopened).text, text);
});

// The chat keeps no open reasoning: a reopened conversation shows it as it was first shown.
Then('the reasoning of the agent is folded', async function (this: ScenarioWorld) {
    assert.deepEqual(Object.keys(reasoningIn(await stored(this))).sort(), ['ended', 'text']);
});
