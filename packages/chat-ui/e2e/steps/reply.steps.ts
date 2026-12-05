// Chat browser steps: a new reply to the last message, stopping a reply being written, and a conversation reopened in
// a later session.
import { expect } from '@playwright/test';
import { FULL_REPLY } from '../../../dev-test-agent/steps/clients/agent-mock.ts';
import { agentMessages, lastAgentMessage, sidebarItem, signIn, signOut, startConversation, userMessages, waitForResponseEnd } from '../chat-page.ts';
import { Given, Then, When } from './fixtures.ts';
import { haveConversation, QUESTION, writeTo } from './write.steps.ts';

When('Marie asks for a new reply to her last message', async ({ chat }) => {
    const page = await chat.page('Marie');
    await page.getByRole('button', { name: 'Regenerate the reply' }).click();
    await waitForResponseEnd(page);
});

Then('the {string} agent writes a new reply to the same message', async ({ chat }, title: string) => {
    const page = await chat.page('Marie');
    await expect(userMessages(page)).toHaveText([QUESTION]);
    await expect(agentMessages(page)).toHaveCount(1);
    await expect(lastAgentMessage(page).getByTestId('reply')).toHaveText(FULL_REPLY);
    const runs = await chat.runsOf(title);
    expect(runs).toHaveLength(2);
    const [first, again] = runs.map(run => run.messages.at(-1));
    expect(again?.content).toBe(QUESTION);
    // A new id: an agent that keeps its own history would take the id it already answered as nothing new to answer.
    expect(again?.id).not.toBe(first?.id);
});

Then('Marie can ask for a new reply to her last message', async ({ chat }) => {
    const page = await chat.page('Marie');
    await waitForResponseEnd(page);
    await expect(page.getByRole('button', { name: 'Regenerate the reply' })).toBeEnabled();
});

Given('Marie has written to the {string} agent and its reply is being written', async ({ chat }, title: string) => {
    await chat.behave(title, 'slow');
    const page = await writeTo(chat, title, QUESTION);
    await expect(lastAgentMessage(page).getByTestId('reply')).toContainText('Let me check');
});

When('Marie stops the reply', async ({ chat }) => {
    await (await chat.page('Marie')).getByRole('button', { name: 'Stop' }).click();
});

Then('the agent stops writing', async ({ chat }) => {
    const page = await chat.page('Marie');
    await waitForResponseEnd(page, 15_000);
    const title = [...chat.agents.keys()][0] ?? '';
    await expect.poll(async () => (await chat.runsOf(title)).at(-1)?.outcome).toBe('stopped');
});

Then('Marie does not see the reply as failed', async ({ chat }) => {
    const page = await chat.page('Marie');
    await waitForResponseEnd(page);
    await expect(page.getByTestId('reply-failure')).toHaveCount(0);
});

Then('Marie can write again in the conversation', async ({ chat }) => {
    const title = [...chat.agents.keys()][0] ?? '';
    await chat.behave(title, 'reply');
    const page = await writeTo(chat, title, 'Thanks');
    await waitForResponseEnd(page);
    await expect(lastAgentMessage(page).getByTestId('reply')).toHaveText(FULL_REPLY);
    expect(chat.conversations).toHaveLength(1);
});

Given('Marie had a conversation with the {string} agent in an earlier session', async ({ chat }, title: string) => {
    const page = await haveConversation(chat, title, QUESTION);
    await signOut(page);
    await signIn(page, 'marie');
});

When('Marie reopens that conversation', async ({ chat }) => {
    const page = await chat.page('Marie');
    // Still shown, the conversation is left first: reopened, it is read again from what the chat keeps.
    if (page.url().endsWith(`/conversations/${chat.conversation}`)) await startConversation(page);
    await sidebarItem(page, chat.conversation).click();
    await expect(page).toHaveURL(new RegExp(`/conversations/${chat.conversation}$`));
});

Then("she sees its messages and the agent's replies", async ({ chat }) => {
    const page = await chat.page('Marie');
    await expect(userMessages(page)).toHaveText([QUESTION]);
    await expect(agentMessages(page).getByTestId('reply')).toHaveText([FULL_REPLY]);
});

Then('she can write to the {string} agent in it', async ({ chat }, title: string) => {
    const page = await writeTo(chat, title, 'And next year?');
    await waitForResponseEnd(page);
    await expect(agentMessages(page)).toHaveCount(2);
    expect(chat.conversations).toHaveLength(1);
});
