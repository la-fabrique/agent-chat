// Chat browser steps: the web addresses the agent writes in its reply, opened in a new tab or left inert.
import { expect } from '@playwright/test';
import { LEAVE_POLICY_ADDRESS, UNSAFE_LINK_TEXT } from '../../../dev-test-agent/steps/clients/agent-mock.ts';
import { lastAgentMessage, waitForResponseEnd } from '../chat-page.ts';
import { Given, Then, When } from './fixtures.ts';

Given('the {string} agent gives the address of the leave policy in its reply', async ({ chat }, title: string) => {
    await chat.behave(title, 'link');
});

Given('the {string} agent gives an unsafe address in its reply', async ({ chat }, title: string) => {
    await chat.behave(title, 'unsafe-link');
});

When('Marie clicks the address in the reply', async ({ chat }) => {
    const page = await chat.page('Marie');
    // The intranet does not exist: the browser is served a stand-in page, so that the tab opens on its address.
    await page.context().route(`${LEAVE_POLICY_ADDRESS}**`, route => route.fulfill({ contentType: 'text/html', body: '<h1>Leave policy</h1>' }));
    const link = lastAgentMessage(page).getByRole('link', { name: LEAVE_POLICY_ADDRESS });
    await expect(link).toHaveAttribute('href', LEAVE_POLICY_ADDRESS);
    chat.openedTab = page.context().waitForEvent('page');
    await link.click();
});

Then('the leave policy opens in a new tab and the conversation stays open', async ({ chat }) => {
    const page = await chat.page('Marie');
    const tab = await (chat.openedTab ?? Promise.reject(new Error('Marie clicked no address')));
    await expect(tab).toHaveURL(LEAVE_POLICY_ADDRESS);
    await expect(page).toHaveURL(new RegExp(`/conversations/${chat.conversation}$`));
    await expect(lastAgentMessage(page).getByTestId('reply')).toContainText(LEAVE_POLICY_ADDRESS);
});

Then('the unsafe address is not a link in the reply', async ({ chat }) => {
    const page = await chat.page('Marie');
    await waitForResponseEnd(page);
    const reply = lastAgentMessage(page).getByTestId('reply');
    await expect(reply).toContainText(UNSAFE_LINK_TEXT);
    await expect(reply.getByRole('link')).toHaveCount(0);
});
