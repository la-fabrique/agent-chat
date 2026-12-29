// Chat browser steps: Marie's session ended from another app of the company, and signing in again.
import { expect, type Page } from '@playwright/test';
import { ensureAgent, signInForm, signOutElsewhere } from '../chat-page.ts';
import { Given, Then, When } from './fixtures.ts';

const messageBox = (page: Page) => page.getByRole('textbox', { name: 'Message' });
const sendButton = (page: Page) => page.getByRole('button', { name: 'Send', exact: true });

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

When('Marie sends her message', async ({ chat }) => {
    await sendButton(await chat.page('Marie')).click();
});

Then('she is asked to sign in', async ({ chat }) => {
    await expect(signInForm(await chat.page('Marie'))).toBeVisible();
});
