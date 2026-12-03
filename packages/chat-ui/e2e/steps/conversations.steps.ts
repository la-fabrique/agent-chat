// Chat browser steps: Marie's conversations in the sidebar list, renamed and archived from the conversation shown.
import { expect } from '@playwright/test';
import { conversationMenu, pageTab, showConversations, sidebarItem } from '../chat-page.ts';
import { Then, When } from './fixtures.ts';

When('Marie opens her conversations', async ({ chat }) => {
    await showConversations(await chat.page('Marie'), false);
});

Then('she sees that conversation', async ({ chat }) => {
    await expect(sidebarItem(await chat.page('Marie'), chat.conversation)).toBeVisible();
});

When('Marie renames it {string}', async ({ chat }, title: string) => {
    const page = await chat.page('Marie');
    await conversationMenu(page, 'Rename');
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Conversation title' }).fill(title);
    await dialog.getByRole('button', { name: 'Rename' }).click();
    await expect(dialog).toHaveCount(0);
});

Then('the conversation is titled {string}', async ({ chat }, title: string) => {
    const page = await chat.page('Marie');
    await expect(sidebarItem(page, chat.conversation).getByTestId('conversation-title')).toHaveText(title);
    // The title is the chat's, not the page's: read again, it stays.
    await page.reload();
    await expect(sidebarItem(page, chat.conversation).getByTestId('conversation-title')).toHaveText(title);
});

When('Marie archives it', async ({ chat }) => {
    const page = await chat.page('Marie');
    await conversationMenu(page, 'Archive');
    await expect(page).toHaveURL(/\/$/);
});

Then('she no longer sees it in her conversations', async ({ chat }) => {
    await expect(sidebarItem(await chat.page('Marie'), chat.conversation)).toHaveCount(0);
});

Then('she finds it among her archived conversations', async ({ chat }) => {
    const page = await chat.page('Marie');
    await showConversations(page, true);
    await expect(pageTab(page, true).locator(`[data-testid="conversation-row"][data-conversation-id="${chat.conversation}"]`)).toBeVisible();
});
