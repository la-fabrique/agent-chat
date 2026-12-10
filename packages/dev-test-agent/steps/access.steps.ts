// Agents meant for some groups: the registry offers them to their members only, and the chat reaches them for their
// members only.
import assert from 'node:assert/strict';
import { Given, Then } from '@cucumber/cucumber';
import type { ScenarioWorld } from './world.ts';

Given('the {quoted} agent is declared and deployed for the {quoted} group', async function (this: ScenarioWorld, title: string, group: string) {
    await this.declareAgent(title, { deployed: 'ready', groups: [group] });
});

Given('{word} is no longer in the {quoted} group', async function (this: ScenarioWorld, person: string, group: string) {
    await this.removeFromGroup(person, group);
});

Then('he is told the agent is not available to him', function (this: ScenarioWorld) {
    assert.equal(this.reply?.error, 'agent_not_offered');
});
