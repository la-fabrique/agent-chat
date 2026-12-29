// Chat browser steps: Marie's session ended from another app of the company, and signing in again.
import { expect, type Page } from '@playwright/test';
import { FULL_REPLY } from '../../../dev-test-agent/steps/clients/agent-mock.ts';
import { ensureAgent, lastAgentMessage, sidebarList, signInForm, signOutElsewhere } from '../chat-page.ts';
import { Given, Then, When } from './fixtures.ts';

const messageBox = (page: Page) => page.getByRole('textbox', { name: 'Message' });
const sendButton = (page: Page) => page.getByRole('button', { name: 'Send', exact: true });
const sessionEnded = (page: Page) => page.getByTestId('session-ended');

Given('Marie signed in to the chat a few minutes ago', async ({ chat }) => {
    // Just signed in, she would be shown an error rather than sent to sign in again; her token lives five minutes.
    await (await chat.page('Marie')).clock.setFixedTime(Date.now() + 2 * 60_000);
});

Given('Marie is writing {string} to the {string} agent', async ({ chat }, text: string, title: string) => {
    const page = await chat.page('Marie');
    await ensureAgent(page, chat.agentId(title));
    await messageBox(page).fill(text);
    chat.lastSent = text;
});

When('Marie signs out from another app', async ({ chat }) => {
    await signOutElsewhere(await chat.page('Marie'));
});

When('Marie comes back to the chat', async ({ chat }) => {
    // A headless browser shows every tab at once: it never tells a tab that it is visible again.
    await (await chat.page('Marie')).evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
});

When("Marie's sign-in expires while the chat reads her conversations", async ({ chat }) => {
    const page = await chat.page('Marie');
    await page.clock.setFixedTime(Date.now() + 6 * 60_000);
    // Any read of the chat renews the expired token first; this one can be started at will.
    await sidebarList(page).getByRole('searchbox', { name: 'Search my conversations' }).fill('leave');
});

When('Marie sends her message', async ({ chat }) => {
    await sendButton(await chat.page('Marie')).click();
});

Then('she is told her session has ended', async ({ chat }) => {
    await expect(sessionEnded(await chat.page('Marie'))).toBeVisible();
});

Then('the message she was writing is still there, and cannot be sent', async ({ chat }) => {
    const page = await chat.page('Marie');
    await expect(messageBox(page)).toHaveValue(chat.lastSent ?? '');
    await expect(sendButton(page)).toBeDisabled();
});

Then("she still sees the agent's reply, and cannot ask for a new one", async ({ chat }) => {
    const page = await chat.page('Marie');
    await expect(lastAgentMessage(page).getByTestId('reply')).toHaveText(FULL_REPLY);
    await expect(page.getByRole('button', { name: 'Regenerate the reply' })).toHaveCount(0);
});

Then('she still sees the question, and cannot answer it', async ({ chat }) => {
    const choices = (await chat.page('Marie')).getByTestId('question-choices').getByRole('button');
    await expect(choices).toHaveCount(2);
    for (const choice of await choices.all()) await expect(choice).toBeDisabled();
});

Then('she can sign in again from there', async ({ chat }) => {
    const page = await chat.page('Marie');
    await sessionEnded(page).getByRole('button', { name: 'Sign in again' }).click();
    await expect(signInForm(page)).toBeVisible();
});

Then('she is asked to sign in', async ({ chat }) => {
    await expect(signInForm(await chat.page('Marie'))).toBeVisible();
});
