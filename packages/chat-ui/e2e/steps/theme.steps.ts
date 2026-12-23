// Chat browser steps: the light or dark theme of the chat, followed from Marie's browser or chosen in its menu.
import { expect, type Page } from '@playwright/test';
import { Then, When } from './fixtures.ts';

type LightOrDark = 'light' | 'dark';

const themeButton = (page: Page) => page.getByRole('button', { name: /^(Change the theme|Changer de thème)$/ });
const themeChoice = (page: Page, theme: string) => page.getByRole('menuitemradio', { name: theme, exact: true });

When(/^Marie's browser (?:is set|turns) to (light|dark)$/, async ({ chat }, colorScheme: LightOrDark) => {
    await (await chat.page('Marie')).emulateMedia({ colorScheme });
});

When(/^Marie (?:has chosen|chooses) the "([^"]+)" theme$/, async ({ chat }, theme: string) => {
    const page = await chat.page('Marie');
    await themeButton(page).click();
    await themeChoice(page, theme).click();
    // The menu stays open after a choice.
    await page.keyboard.press('Escape');
    await expect(themeChoice(page, theme)).toHaveCount(0);
});

When('Marie chooses the {string} theme with the keyboard', async ({ chat }, theme: string) => {
    const page = await chat.page('Marie');
    await themeButton(page).focus();
    await page.keyboard.press('Enter');
    await expect(themeChoice(page, theme)).toBeVisible();
    // Typing the start of an entry moves to it, whatever its place in the menu.
    await page.keyboard.type(theme.slice(0, 2));
    await expect(themeChoice(page, theme)).toBeFocused();
    await page.keyboard.press('Enter');
});

When('Marie loads the chat again', async ({ chat }) => {
    const page = await chat.page('Marie');
    // Without its script files the app never starts: the page stays as it is before its first screen.
    await page.route('**/*', route => (route.request().resourceType() === 'script' ? route.abort() : route.fallback()));
    await page.reload();
});

Then(/^the chat is (light|dark)$/, async ({ chat }, theme: LightOrDark) => {
    await expect((await chat.page('Marie')).locator('html')).toHaveCSS('color-scheme', theme);
});

Then('the chat is dark before its first screen shows', async ({ chat }) => {
    const page = await chat.page('Marie');
    await expect(page.locator('#root')).toBeEmpty();
    // The class rather than the style: the development server loads the styles with the scripts.
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
});
