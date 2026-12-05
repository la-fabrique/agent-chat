// The actions the agent runs itself while it replies, as the chat keeps them. Opening and folding an action happen in
// the browser only: the chat keeps no such state, which is what these steps check through the API.
import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { AFTER_ACTIONS, type Behaviour } from './clients/agent-mock.ts';
import type { StoredAction, StoredMessage } from './clients/chat-api.ts';
import type { ScenarioWorld } from './world.ts';

/** The tool behind the label the person reads: "Read leave balance" is `read_leave_balance`. */
const toolOf = (label: string) => label.toLowerCase().replaceAll(' ', '_');

async function stored(world: ScenarioWorld): Promise<StoredMessage[]> {
    return (await world.chat('Marie')).messages(world.conversation);
}

function actionIn(messages: StoredMessage[], label: string): StoredAction {
    const action = messages.find(m => m.action?.tool === toolOf(label))?.action;
    assert.ok(action, `no action "${label}" in ${JSON.stringify(messages)}`);
    return action;
}

const behaviours: [string, Behaviour][] = [
    ['the {quoted} agent reads the leave balance before it replies', 'act'],
    ['the {quoted} agent reads the leave balance slowly', 'act-slowly'],
    ['the {quoted} agent reads the leave balance without telling what it got back, before it replies', 'act-no-result'],
    ['the {quoted} agent reads the leave balance in the middle of a message it goes on with after', 'act-in-message'],
    ['the {quoted} agent fails while it reads the leave balance', 'act-fail'],
    ['the {quoted} agent reads the leave balance, the team calendar and the leave policy before it replies', 'act-three'],
    ['the {quoted} agent reads the leave balance, writes, then reads the team calendar', 'act-write-act'],
    ['the {quoted} agent reads the leave balance, then the team calendar, slowly', 'act-twice-slowly']
];
for (const [phrase, behaviour] of behaviours) {
    Given(phrase, async function (this: ScenarioWorld, title: string) {
        await this.behave(title, behaviour);
    });
}

Given(
    'the {quoted} agent reads the leave balance, then asks {quoted} with the choices {quoted} and {quoted}',
    async function (this: ScenarioWorld, title: string, question: string, first: string, second: string) {
        await this.behave(title, 'act-then-ask', { question, choices: [first, second] });
    }
);

Given('the {quoted} agent has read the leave balance in its reply to Marie', async function (this: ScenarioWorld, title: string) {
    await this.behave(title, 'act');
    assert.equal((await this.write('Marie', title, 'How many days of leave do I have left?')).text, AFTER_ACTIONS);
});

// The agent numbers its calls afresh on every run: both actions come under the same call id.
Given('the {quoted} agent has read the leave balance in each of its two replies to Marie', async function (this: ScenarioWorld, title: string) {
    await this.behave(title, 'act');
    assert.equal((await this.write('Marie', title, 'How many days of leave do I have left?')).text, AFTER_ACTIONS);
    assert.equal((await this.writeIn('Marie', this.conversation, 'And next year?')).text, AFTER_ACTIONS);
});

// Once the call is relayed, the chat has kept its action: it saves each event before it reads the next one.
async function writeUntilAction(this: ScenarioWorld, text: string, title: string): Promise<void> {
    await this.startWriting('Marie', title, text, event => event.type === 'TOOL_CALL_END');
}
Given('Marie has written {quoted} to the {quoted} agent, which runs an action', writeUntilAction);
When('Marie writes {quoted} to the {quoted} agent, which runs an action', writeUntilAction);

async function open(this: ScenarioWorld, label: string): Promise<void> {
    this.reopened = await stored(this);
    actionIn(this.reopened, label);
}
Given('Marie has opened the action {quoted}', open);
When('Marie opens the action {quoted}', open);

/** The actions of the tool, one per reply, in the order of the replies. */
const actionsOf = (messages: StoredMessage[], label: string) => messages.filter(m => m.action?.tool === toolOf(label));

When('Marie opens the action {quoted} of the first reply', async function (this: ScenarioWorld, label: string) {
    this.reopened = await stored(this);
    const [first, second] = actionsOf(this.reopened, label);
    assert.ok(first && second, `two actions "${label}" expected: ${JSON.stringify(this.reopened)}`);
    assert.equal(first.action?.toolCallId, second.action?.toolCallId, 'the agent was to use the same call id in both replies');
    assert.notEqual(first.id, second.id);
});

Then('Marie sees the action {quoted} done, before the reply of the {quoted} agent', async function (this: ScenarioWorld, label: string, _title: string) {
    const messages = await stored(this);
    assert.ok(isDone(actionIn(messages, label)), `the action "${label}" is not done: ${JSON.stringify(messages)}`);
    const action = messages.findIndex(m => m.action?.tool === toolOf(label));
    const reply = messages.findIndex(m => m.text === AFTER_ACTIONS);
    assert.ok(action !== -1 && action < reply, `the action does not come before the reply: ${JSON.stringify(messages)}`);
});

/** With its result, or without one in a reply that finished: an agent need not stream it. */
const isDone = (action: StoredAction) => (action.result !== undefined || action.finished === true) && !action.failed;

Then('Marie sees the action {quoted} done', async function (this: ScenarioWorld, label: string) {
    const action = actionIn(await stored(this), label);
    assert.ok(isDone(action), `the action "${label}" is not done: ${JSON.stringify(action)}`);
});

Then('Marie sees no action in the conversation', async function (this: ScenarioWorld) {
    assert.deepEqual(
        (await stored(this)).filter(m => m.action),
        []
    );
});

Then('Marie sees the action {quoted} running', async function (this: ScenarioWorld, label: string) {
    const action = actionIn(await stored(this), label);
    assert.ok(action.result === undefined && !action.failed && !action.finished, `the action "${label}" is not running: ${JSON.stringify(action)}`);
});

Then('Marie sees the action {quoted} that did not work', async function (this: ScenarioWorld, label: string) {
    const action = actionIn(await stored(this), label);
    assert.equal(action.result, undefined);
    assert.equal(action.failed, true);
});

// Stopped, the action has no result, and the reply did not fail.
Then('Marie sees the action {quoted} interrupted', async function (this: ScenarioWorld, label: string) {
    const action = actionIn(await stored(this), label);
    assert.equal(action.result, undefined);
    assert.equal(action.failed, undefined);
    assert.equal(action.finished, undefined);
});

Then(
    'Marie sees one line {quoted} that opens to {quoted}, {quoted} and {quoted}',
    async function (this: ScenarioWorld, _line: string, first: string, second: string, third: string) {
        const tools = (await stored(this)).filter(m => m.action).map(m => m.action?.tool);
        assert.deepEqual(tools, [first, second, third].map(toolOf));
        assertAdjacent(await stored(this), [first, second, third]);
    }
);

Then('Marie sees the actions {quoted} and {quoted} on two lines', async function (this: ScenarioWorld, first: string, second: string) {
    const kinds = (await stored(this)).filter(m => m.role === 'assistant').map(m => m.action?.tool ?? 'text');
    assert.deepEqual(kinds, [toolOf(first), 'text', toolOf(second), 'text']);
});

function assertAdjacent(messages: StoredMessage[], labels: string[]): void {
    const start = messages.findIndex(m => m.action?.tool === toolOf(labels[0] ?? ''));
    assert.deepEqual(
        messages.slice(start, start + labels.length).map(m => m.action?.tool),
        labels.map(toolOf)
    );
}

Then('she sees that the agent sent {string} and got back {string}', function (this: ScenarioWorld, input: string, result: string) {
    const action = this.reopened.find(m => m.action)?.action;
    assert.equal(action?.input, input);
    assert.equal(action?.result, result);
});

Then('she still sees what the agent sent for {quoted} once the line reads {quoted}', async function (this: ScenarioWorld, label: string, _line: string) {
    // The next action joins the line once the agent calls it, a few seconds into the slow reply.
    for (let attempt = 0; attempt < 60; attempt++) {
        const actions = (await stored(this)).filter(m => m.action);
        if (actions.length === 2) {
            assertAdjacent(await stored(this), [label, 'Read team calendar']);
            assert.equal(actionIn(actions, label).input, '{"employee":"marie"}');
            return;
        }
        await new Promise(resolve => setTimeout(resolve, 250));
    }
    assert.fail('the next action never joined the line');
});

Then('the action {quoted} of the second reply is folded', async function (this: ScenarioWorld, label: string) {
    const second = actionsOf(await stored(this), label)[1]?.action;
    assert.ok(second, `no second action "${label}"`);
    assert.deepEqual(Object.keys(second).sort(), ['input', 'result', 'tool', 'toolCallId']);
});

// The chat keeps no open action: a reopened conversation shows each one as it was first shown.
Then('the action {quoted} is folded', async function (this: ScenarioWorld, label: string) {
    const action = actionIn(await stored(this), label);
    assert.deepEqual(Object.keys(action).sort(), ['input', 'result', 'tool', 'toolCallId']);
});
