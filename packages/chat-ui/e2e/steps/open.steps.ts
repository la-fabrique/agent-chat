// Chat browser steps: an agent that speaks first greets Marie when she opens a new conversation with it.
import { expect } from '@playwright/test';
import { FULL_REPLY, textOf } from '../../../dev-test-agent/steps/clients/agent-mock.ts';
import { agentMessages, chooseAgent, userMessages, waitForResponseEnd } from '../chat-page.ts';
import { setUpSpeech } from '../speech-double.ts';
import { Given, Then, When } from './fixtures.ts';

Given('the {string} agent is declared and deployed with the opening message {string}', async ({ chat }, title: string, opening: string) => {
    await chat.deployAgent(title, { openingMessage: opening });
});

Given("Marie's browser is in French", async ({ chat }) => {
    const page = await chat.page('Marie');
    await page.setExtraHTTPHeaders({ 'accept-language': 'fr' });
    await setUpSpeech(page, { language: 'fr-FR' });
});

When('Marie opens a new conversation with the {string} agent', async ({ chat }, title: string) => {
    await chooseAgent(await chat.page('Marie'), chat.agentId(title));
});

Then("the {string} agent receives only its opening message, with Marie's language {string}", async ({ chat }, title: string, language: string) => {
    await waitForResponseEnd(await chat.page('Marie'));
    await expect.poll(async () => (await chat.runsOf(title)).map(run => run.messages.map(m => m.role))).toEqual([['user']]);
    const [opening] = (await chat.runsOf(title))[0]?.messages ?? [];
    expect(textOf(opening)?.endsWith(`The user's language is: ${language}`)).toBe(true);
});

Then('Marie sees the reply of the {string} agent as the first message of the conversation', async ({ chat }, _title: string) => {
    const page = await chat.page('Marie');
    await expect(agentMessages(page).getByTestId('reply')).toHaveText([FULL_REPLY]);
    await expect(userMessages(page)).toHaveCount(0);
});
