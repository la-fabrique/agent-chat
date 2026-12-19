// Several agents in one conversation: Marie names the agents her message is for, each named agent writes its own
// reply under its own name, and what the others said reaches an agent quoted in the message it answers.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Given, Then, When } from '@cucumber/cucumber';
import { DAYS_LEFT_REPLY, FULL_REPLY, quotedTurnsOf, SLOW_REPLY, textOf } from './clients/agent-mock.ts';
import type { StoredMessage } from './clients/chat-api.ts';
import type { ScenarioWorld } from './world.ts';

const FIRST_MESSAGE = 'How many days of leave do I have left?';

/** Marie starts a conversation with the agents and writes her first message to all of them. */
async function converseWith(world: ScenarioWorld, titles: string[], text = FIRST_MESSAGE): Promise<void> {
    const conversationId = randomUUID();
    for (const title of titles) if (!world.isDeclared(title)) await world.declareAgent(title, { deployed: 'ready' });
    await world.hold('Marie', conversationId, titles);
    await world.writeTo('Marie', conversationId, text, titles);
    for (const title of titles) assert.equal(world.replies.get(title)?.text, FULL_REPLY);
}

/** What was written after Marie's last message, each reply with the name the conversation shows for its agent. */
async function repliesToLastMessage(world: ScenarioWorld, messages?: StoredMessage[]): Promise<{ name: string | undefined; text: string }[]> {
    const chat = await world.chat('Marie');
    const stored = messages ?? (await chat.messages(world.conversation));
    const { agents } = await chat.conversation(world.conversation);
    return stored.slice(stored.findLastIndex(m => m.role === 'user') + 1).map(m => ({ name: agents.find(a => a.agent === m.agent)?.name, text: m.text }));
}

Given('Marie has a conversation with the {quoted} and {quoted} agents', async function (this: ScenarioWorld, first: string, second: string) {
    await converseWith(this, [first, second]);
});

Given(
    'Marie has started a conversation with the {quoted} and {quoted} agents by writing to the {quoted} agent only',
    async function (this: ScenarioWorld, first: string, second: string, written: string) {
        const conversationId = randomUUID();
        await this.hold('Marie', conversationId, [first, second]);
        await this.writeTo('Marie', conversationId, FIRST_MESSAGE, [written]);
        assert.equal(this.replies.get(written)?.text, FULL_REPLY);
    }
);

Given('Marie has written {quoted} to the {quoted} and {quoted} agents', async function (this: ScenarioWorld, text: string, first: string, second: string) {
    await converseWith(this, [first, second], text);
});

Given('the {quoted} agent has replied {quoted}', async function (this: ScenarioWorld, title: string, text: string) {
    assert.equal(text, DAYS_LEFT_REPLY);
    await this.behave(title, 'days-left');
    await this.writeTo('Marie', this.conversation, FIRST_MESSAGE, [title]);
    assert.equal(this.replies.get(title)?.text, text);
});

Given('the {quoted} agent is writing its reply', async function (this: ScenarioWorld, title: string) {
    await this.behave(title, 'slow');
    await this.startWritingIn('Marie', this.conversation, 'When is the next payday?', [title]);
});

When('Marie writes {quoted} to the {quoted} agent in that conversation', async function (this: ScenarioWorld, text: string, title: string) {
    await this.writeTo('Marie', this.conversation, text, [title]);
});

When(
    'Marie writes {quoted} to the {quoted} and {quoted} agents in that conversation',
    async function (this: ScenarioWorld, text: string, first: string, second: string) {
        await this.writeTo('Marie', this.conversation, text, [first, second]);
    }
);

When('Marie writes {quoted} to the {quoted} and {quoted} agents', async function (this: ScenarioWorld, text: string, first: string, second: string) {
    const conversationId = randomUUID();
    await this.hold('Marie', conversationId, [first, second]);
    await this.writeTo('Marie', conversationId, text, [first, second]);
});

Then('only the {quoted} agent replies', async function (this: ScenarioWorld, title: string) {
    assert.equal(this.replies.get(title)?.error, undefined);
    assert.deepEqual(await repliesToLastMessage(this), [{ name: title, text: FULL_REPLY }]);
    for (const other of this.agentsOf(this.conversation).filter(held => held !== title)) {
        const received = (await this.runsOf(other)).flatMap(run => run.messages.map(textOf));
        assert.ok(!received.includes(this.lastMessage?.text), `the "${other}" agent received the message`);
    }
});

Then('no agent replies', async function (this: ScenarioWorld) {
    assert.equal(this.reply?.error, undefined);
    assert.equal(this.reply?.text, '');
    assert.equal(this.reply?.events.at(-1)?.type, 'RUN_FINISHED');
    const stored = await (await this.chat('Marie')).messages(this.conversation);
    assert.deepEqual([stored.at(-1)?.role, stored.at(-1)?.text], ['user', this.lastMessage?.text]);
    for (const title of this.agentsOf(this.conversation)) {
        const received = (await this.runsOf(title)).flatMap(run => run.messages.map(textOf));
        assert.ok(!received.includes(this.lastMessage?.text), `the "${title}" agent received the message`);
    }
});

Then('the {quoted} and {quoted} agents each reply under their own name', async function (this: ScenarioWorld, first: string, second: string) {
    for (const title of [first, second]) assert.equal(this.replies.get(title)?.text, FULL_REPLY);
    assert.deepEqual((await repliesToLastMessage(this)).map(reply => reply.name).sort(), [first, second].sort());
});

Then(
    'the {quoted} and {quoted} agents each reply in a new conversation, under their own name',
    async function (this: ScenarioWorld, first: string, second: string) {
        for (const title of [first, second]) assert.deepEqual([this.replies.get(title)?.error, this.replies.get(title)?.text], [undefined, FULL_REPLY]);
        assert.deepEqual(await repliesToLastMessage(this), [
            { name: first, text: FULL_REPLY },
            { name: second, text: FULL_REPLY }
        ]);
        const listed = (await (await this.chat('Marie')).conversations()).find(c => c.id === this.conversation);
        assert.deepEqual(
            listed?.agents.map(a => a.name),
            [first, second]
        );
    }
);

Then('the two replies keep the order in which Marie named the agents', async function (this: ScenarioWorld) {
    const stored = await (await this.chat('Marie')).messages(this.conversation);
    const named = stored.findLast(m => m.role === 'user')?.to ?? [];
    assert.equal(named.length, 2);
    assert.deepEqual(
        stored.slice(stored.findLastIndex(m => m.role === 'user') + 1).map(m => m.agent),
        named
    );
});

Then('the {quoted} agent replies', function (this: ScenarioWorld, title: string) {
    assert.deepEqual([this.replies.get(title)?.error, this.replies.get(title)?.text], [undefined, FULL_REPLY]);
});

Then('the {quoted} agent replies in that conversation', async function (this: ScenarioWorld, title: string) {
    assert.deepEqual([this.replies.get(title)?.error, this.replies.get(title)?.text], [undefined, FULL_REPLY]);
    assert.ok((await repliesToLastMessage(this)).some(reply => reply.name === title && reply.text === FULL_REPLY));
});

Then('the {quoted} agent goes on writing its reply', async function (this: ScenarioWorld, title: string) {
    // The start of the reply was read while waiting for it to be under way: what is read here is its end.
    const reply = await this.readWriting(title);
    assert.ok(reply.text.length > 0 && SLOW_REPLY.endsWith(reply.text), reply.text);
    assert.equal(reply.events.at(-1)?.type, 'RUN_FINISHED');
});

Then('she is told the {quoted} agent is busy', function (this: ScenarioWorld, title: string) {
    assert.equal(this.replies.get(title)?.error, 'reply_in_progress');
});

Then('she is told the {quoted} agent is not in the conversation', function (this: ScenarioWorld, title: string) {
    assert.equal(this.replies.get(title)?.error, 'agent_not_in_conversation');
});

Then(
    'the {quoted} agent receives the reply {quoted} of the {quoted} agent, under its name',
    async function (this: ScenarioWorld, title: string, text: string, author: string) {
        const received = (await this.runsOf(title)).at(-1)?.messages.at(-1);
        assert.equal(textOf(received), this.lastMessage?.text);
        assert.ok(
            quotedTurnsOf(received).some(turn => turn.author === author && turn.text === text),
            `the "${title}" agent received ${JSON.stringify(received?.content)}`
        );
    }
);

Then('she sees in the conversation that the {quoted} agent failed', async function (this: ScenarioWorld, title: string) {
    assert.equal(this.replies.get(title)?.events.at(-1)?.type, 'RUN_ERROR');
    // What the agent wrote before failing stays in the conversation.
    const kept = (await repliesToLastMessage(this)).find(reply => reply.name === title);
    assert.match(kept?.text ?? '', /^Let me check/);
});

Then('she sees the replies of the {quoted} agent under its name', async function (this: ScenarioWorld, title: string) {
    const replies = (await repliesToLastMessage(this, this.reopened)).filter(reply => reply.name === title);
    assert.deepEqual(
        replies.map(reply => reply.text),
        [FULL_REPLY]
    );
});

Then('she sees each reply under the name of its agent', async function (this: ScenarioWorld) {
    assert.deepEqual(
        await repliesToLastMessage(this, this.reopened),
        this.agentsOf(this.conversation).map(name => ({ name, text: FULL_REPLY }))
    );
});

Then('she can write to the {quoted} and {quoted} agents in it', async function (this: ScenarioWorld, first: string, second: string) {
    await this.writeTo('Marie', this.conversation, 'And next year?', [first, second]);
    for (const title of [first, second]) assert.deepEqual([this.replies.get(title)?.error, this.replies.get(title)?.text], [undefined, FULL_REPLY]);
});
