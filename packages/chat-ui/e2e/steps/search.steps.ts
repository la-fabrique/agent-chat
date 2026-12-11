// Chat browser steps: Marie searches her conversations from the box above the sidebar list.
import { sidebarList } from '../chat-page.ts';
import { When } from './fixtures.ts';

When('Marie searches her conversations for {string}', async ({ chat }, text: string) => {
    const page = await chat.page('Marie');
    const searched = page.waitForResponse(res => new URL(res.url()).searchParams.get('search') === text.trim() && res.ok());
    await sidebarList(page).getByRole('searchbox', { name: 'Search my conversations' }).fill(text);
    await searched;
});
