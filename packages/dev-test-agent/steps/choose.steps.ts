// The agents offered: those declared and deployed in the agent registry, shown by title and description.
import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import type { ScenarioWorld } from './world.ts';

Given('the {quoted} agent is declared but not deployed', async function (this: ScenarioWorld, title: string) {
    await this.declareAgent(title);
});

Given('the {quoted} agent is declared and its deployment is not ready', async function (this: ScenarioWorld, title: string) {
    await this.declareAgent(title, { deployed: 'not ready' });
});

Given('the {quoted} agent is declared and deployed with the description {quoted}', async function (this: ScenarioWorld, title: string, description: string) {
    await this.declareAgent(title, { deployed: 'ready', description });
});

Given('an agent named {quoted} without a title is declared and deployed', async function (this: ScenarioWorld, name: string) {
    await this.declareAgent(name, { deployed: 'ready', titled: false });
});

When('{word} opens the list of agents', async function (this: ScenarioWorld, person: string) {
    this.offered = await (await this.chat(person)).agents();
});

const offered = (world: ScenarioWorld, title: string) => world.offered.find(a => a.agent === world.agentId(title));

Then('she/he sees the {quoted} agent', function (this: ScenarioWorld, title: string) {
    assert.equal(offered(this, title)?.name, title);
});

Then('she/he does not see the {quoted} agent', function (this: ScenarioWorld, title: string) {
    assert.equal(offered(this, title), undefined);
});

Then('she sees the {quoted} agent described as {quoted}', function (this: ScenarioWorld, title: string, description: string) {
    assert.equal(offered(this, title)?.description, description);
});
