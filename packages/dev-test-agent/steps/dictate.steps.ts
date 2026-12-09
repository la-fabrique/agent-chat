// Dictation as the API sees it: the choice to send as soon as the person stops follows their account, and a dictated
// message leaves as a written one. What only the browser does (microphone, message box) is proven by the web app.
import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import type { ScenarioWorld } from './world.ts';

/** A new sign-in: a later session and another computer both start from the account alone. */
async function signInAgain(world: ScenarioWorld, person: string): Promise<void> {
    world.signOut(person);
    await world.chat(person);
}

Given('Marie has chosen to send as soon as she stops dictating', async function (this: ScenarioWorld) {
    await this.choose('Marie', { sendWhenDictationStops: true });
});

Given('Marie has dictated {quoted}', function (this: ScenarioWorld, text: string) {
    this.dictated = text;
});

When('Marie comes back to the chat in a later session', async function (this: ScenarioWorld) {
    await signInAgain(this, 'Marie');
});

When('Marie signs in to the chat from another computer', async function (this: ScenarioWorld) {
    await signInAgain(this, 'Marie');
});

When('Jean signs in to the chat', async function (this: ScenarioWorld) {
    await this.chat('Jean');
});

When('Marie sends it', async function (this: ScenarioWorld) {
    assert.ok(this.dictated, 'Marie dictated nothing');
    await this.writeIn('Marie', this.conversation, this.dictated);
});

Then('the chat still sends as soon as she stops dictating', async function (this: ScenarioWorld) {
    assert.deepEqual(await (await this.chat('Marie')).preferences(), { sendWhenDictationStops: true });
});

Then('the chat waits for Jean to send what Jean dictated', async function (this: ScenarioWorld) {
    assert.deepEqual(await (await this.chat('Jean')).preferences(), { sendWhenDictationStops: false });
});

Then('the {quoted} agent receives {quoted} as a written message', async function (this: ScenarioWorld, title: string, text: string) {
    const received = (await this.runsOf(title)).at(-1)?.messages.at(-1);
    assert.deepEqual({ role: received?.role, content: received?.content }, { role: 'user', content: text });
});
