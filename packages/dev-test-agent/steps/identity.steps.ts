// Agents that need to know who writes: the chat sends them the person's token, issued for the tools they name, and
// the agent's tools check it as any token of the company's accounts.
import assert from 'node:assert/strict';
import { Given, Then } from '@cucumber/cucumber';
import type { ScenarioWorld } from './world.ts';

Given(
    'the {quoted} agent is declared and deployed and asks to know who writes, for its {quoted} tools',
    async function (this: ScenarioWorld, title: string, tools: string) {
        await this.declareAgent(title, { deployed: 'ready', personAudience: tools });
    }
);

Given(
    'the {quoted} agent is declared and deployed, requires a fixed token and asks to know who writes, for its {quoted} tools',
    async function (this: ScenarioWorld, title: string, tools: string) {
        await this.declareAgent(title, { deployed: 'ready', fixedToken: 'stored', personAudience: tools });
    }
);

Then('the {quoted} agent learns that Marie writes, for its {quoted} tools only', async function (this: ScenarioWorld, title: string, tools: string) {
    const token = (await this.runsOf(title)).at(-1)?.personToken;
    assert.ok(token, 'the agent got no token of the person');
    const claims = await this.checkedPersonToken(token);
    assert.equal(claims.sub, await this.subjectOf('Marie'));
    assert.deepEqual(claims.aud, [tools]);
});

Then('the {quoted} agent learns it anew with each message', async function (this: ScenarioWorld, title: string) {
    const tokens = (await this.runsOf(title)).map(run => run.personToken);
    assert.ok(tokens.length >= 2 && tokens.every(Boolean), `every message should bring a token: ${tokens.length} runs`);
    assert.equal(new Set(tokens).size, tokens.length);
});

Then('the {quoted} agent does not learn who writes', async function (this: ScenarioWorld, title: string) {
    const runs = await this.runsOf(title);
    assert.ok(runs.length > 0, 'the agent got no message');
    assert.ok(runs.every(run => run.personToken === undefined));
});
