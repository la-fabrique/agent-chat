// Chat browser steps: the agents of the scenario, declared and deployed in the agent registry, and the list of agents
// a new conversation offers.
import { expect } from '@playwright/test';
import { agentChoice, reloadAgents, startConversation } from '../chat-page.ts';
import { Given, Then, When } from './fixtures.ts';

Given('Marie is signed in to the chat', async ({ chat }) => {
    await chat.page('Marie');
});

Given('the {string} agent is declared and deployed', async ({ chat }, title: string) => {
    await chat.deployAgent(title);
});

Given('the {string} agent is declared and deployed for the {string} group', async ({ chat }, title: string, group: string) => {
    await chat.deployAgent(title, { groups: [group] });
});

Given('the {string} agent fails while replying', async ({ chat }, title: string) => {
    await chat.behave(title, 'fail');
});

When('Marie opens the list of agents', async ({ chat }) => {
    const page = await chat.page('Marie');
    // The list is read when the chat opens: an agent deployed since then shows after a reload.
    await reloadAgents(page);
    await startConversation(page);
});

Then('she sees the {string} agent', async ({ chat }, title: string) => {
    await expect(agentChoice(await chat.page('Marie'), chat.agentId(title))).toHaveText(title);
});
