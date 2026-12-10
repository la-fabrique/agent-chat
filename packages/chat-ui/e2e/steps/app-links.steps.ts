// Chat browser steps: the links to the company's other apps at the bottom of the menu. The stack's links file offers
// the "Intranet" to everyone, in the chat's tab, and the "HR portal" to the "hr" group, in a new tab.
import { expect, type Page } from '@playwright/test';
import { Then, When } from './fixtures.ts';

const INTRANET = 'https://intranet.example.com/';
const HR_PORTAL = 'https://hr.example.com/';

const otherApps = (page: Page) => page.getByRole('navigation', { name: /^(Other apps|Autres interfaces)$/ });

Then('she sees the other apps {string} and {string}', async ({ chat }, first: string, second: string) => {
    await expect(otherApps(await chat.page('Marie')).getByRole('link')).toHaveText([first, second]);
});

When("Marie's chat is in French", async ({ chat }) => {
    // The chat reads its language when loaded; ?lng= sets it whatever the browser's.
    await (await chat.page('Marie')).goto('/?lng=fr');
});

When('Marie opens the other app {string}', async ({ chat }, name: string) => {
    const page = await chat.page('Marie');
    // The apps do not exist: the browser is served stand-in pages, so that a tab opens on their address.
    for (const address of [INTRANET, HR_PORTAL])
        await page.context().route(`${address}**`, route => route.fulfill({ contentType: 'text/html', body: `<h1>${address}</h1>` }));
    chat.openedTab = page.context().waitForEvent('page');
    // A link opened in the chat's tab opens no other: the wait ends when the scenario closes the browser.
    chat.openedTab.catch(() => undefined);
    await otherApps(page).getByRole('link', { name }).click();
});

Then('the HR portal opens in a new tab', async ({ chat }) => {
    const tab = await (chat.openedTab ?? Promise.reject(new Error('Marie opened no app')));
    await expect(tab).toHaveURL(HR_PORTAL);
});

Then('the chat stays open in its tab', async ({ chat }) => {
    await expect(otherApps(await chat.page('Marie'))).toBeVisible();
});

Then('the intranet replaces the chat in its tab', async ({ chat }) => {
    await expect(await chat.page('Marie')).toHaveURL(INTRANET);
});
