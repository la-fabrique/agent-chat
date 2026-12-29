// Marie's actions in the chat (sign-in, new conversation and choice of its agent, sending, list of active or archived
// conversations) and reading what it shows. A recorder installed in the page keeps the successive texts of the last
// reply: a passing state (partial text) is thus proven afterwards, without depending on the pace of the agent.
import { expect, type Locator, type Page } from '@playwright/test';

export const BASE_URL = 'http://localhost:5175';

export type Snapshot = { text: string; running: boolean };
type TracedWindow = { __chatTrace: Snapshot[] };

/** Recorder of the states of the last reply shown, replayed at each page load. */
export function recordResponses(): void {
    const w = window as unknown as TracedWindow;
    w.__chatTrace = [];
    const snapshot = () => {
        const last = [...document.querySelectorAll('[data-testid="agent-message"]')].at(-1);
        if (!last) return;
        const text = [...last.querySelectorAll<HTMLElement>('[data-testid="reply"]')].map(b => b.innerText).join('\n');
        const running = last.getAttribute('data-running') === 'true';
        const previous = w.__chatTrace.at(-1);
        if (previous?.text !== text || previous?.running !== running) w.__chatTrace.push({ text, running });
    };
    new MutationObserver(snapshot).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
}

export const resetTrace = (page: Page) => page.evaluate(() => ((window as unknown as TracedWindow).__chatTrace = []));
export const readTrace = (page: Page) => page.evaluate(() => (window as unknown as TracedWindow).__chatTrace);

const KEYCLOAK_LOGIN = /keycloak\.chat\.local:8180\/realms\/agents\//;

/** Real sign-in on the Keycloak page of the agents realm (password = username), where the chat redirects right away. */
export async function signIn(page: Page, username: string): Promise<void> {
    // A page already open on the chat goes to Keycloak by itself: navigating again would cancel that redirect.
    if (!page.url().startsWith(BASE_URL) && !KEYCLOAK_LOGIN.test(page.url())) await page.goto('/');
    await page.waitForURL(KEYCLOAK_LOGIN);
    await page.locator('#username').fill(username);
    await page.locator('#password').fill(username);
    await page.locator('#kc-login').click();
    await page.waitForURL(url => url.origin === BASE_URL && !url.pathname.startsWith('/callback'));
    await expect(page.getByTestId('current-user')).toBeVisible();
}

export async function signOut(page: Page): Promise<void> {
    await page.getByTestId('current-user').click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(signInForm(page)).toBeVisible({ timeout: 30_000 });
}

/** Keycloak sign-in form, where the chat sends any person not signed in. */
export const signInForm = (page: Page) => page.locator('#kc-login');

/** Signs the person out as another app of the company does: at Keycloak, in another tab of the same browser. */
export async function signOutElsewhere(page: Page): Promise<void> {
    const otherApp = await page.context().newPage();
    await otherApp.goto('http://keycloak.chat.local:8180/realms/agents/protocol/openid-connect/logout');
    await otherApp.locator('#kc-logout').click();
    await expect(otherApp.getByRole('heading', { name: 'You are logged out' })).toBeVisible();
    await otherApp.close();
}

export const agentCard = (page: Page) => page.getByTestId('agent-card');
export const agentMessages = (page: Page) => page.getByTestId('agent-message');
export const lastAgentMessage = (page: Page) => agentMessages(page).last();
export const userMessages = (page: Page) => page.getByTestId('user-message');
const exchanges = (page: Page) => page.locator('[data-streaming]');

/** Text shown of a reply, without its actions or its failure. */
export async function responseText(message: Locator): Promise<string> {
    return (await message.getByTestId('reply').allInnerTexts()).join('\n');
}

/** Drop-down list of the offered agents, in the welcome of a new conversation. */
const agentSelect = (page: Page) => page.getByRole('combobox', { name: 'Agent', exact: true });

/** Option of an agent in the list of offered agents. */
export const agentChoice = (page: Page, agent: string) => agentSelect(page).locator(`option[value="${agent}"]`);

/** Loads the chat again, as a new visit of the same tab. */
export async function reloadChat(page: Page): Promise<void> {
    await page.reload();
    await expect(page.getByTestId('current-user')).toBeVisible();
}

/** Rereads the list of offered agents, read when the chat opens: the page is reloaded. */
export async function reloadAgents(page: Page): Promise<void> {
    await reloadChat(page);
    await expect(page.getByText('Loading the agents…')).toHaveCount(0);
}

/** Choice of an agent in the list that a new conversation shows (started if needed); the list is read again if needed. */
export async function chooseAgent(page: Page, agent: string): Promise<void> {
    if (!(await agentSelect(page).isVisible())) await startConversation(page);
    if ((await agentChoice(page, agent).count()) === 0) await reloadAgents(page);
    await agentSelect(page).selectOption(agent);
    await expect(agentCard(page)).toHaveAttribute('data-agent', agent);
}

/** "New conversation" button of the sidebar (the conversations page has another one, at its head). */
export const newConversationButton = (page: Page) => page.getByRole('button', { name: 'New conversation' }).first();

/** Sidebar button that starts a new conversation: its welcome offers the choice of the agent. */
export async function startConversation(page: Page): Promise<void> {
    await newConversationButton(page).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('welcome')).toBeVisible();
}

/** The agents of the conversation named in the header, three at most, in the order they joined. */
export const conversationAgents = (page: Page) => page.getByTestId('conversation-agent');

/** The initials of an agent of the conversation, in its colour. */
export const agentInitials = (page: Page, agent: string) =>
    page
        .getByRole('listitem')
        .filter({ has: page.locator(`[data-testid="conversation-agent"][data-agent="${agent}"]`) })
        .locator('[data-slot="avatar-fallback"]');

/** The number of agents the header does not name. */
export const otherAgents = (page: Page) => page.getByTestId('other-agents');

/** Agents the header names, by their identifiers. */
export const presentedAgents = (page: Page) => conversationAgents(page).evaluateAll(agents => agents.map(agent => agent.getAttribute('data-agent')));

/** Conversation with this agent alone if the one shown is not: a new one starts, with it. */
export async function ensureAgent(page: Page, agent: string): Promise<void> {
    if ((await presentedAgents(page)).join() !== agent) await chooseAgent(page, agent);
}

/** Adds an agent to the conversation shown, by typing @, and leaves the message as it was; the list is read again if needed. */
export async function addAgent(page: Page, agent: string): Promise<void> {
    const written = await messageBox(page).inputValue();
    await typeInMessage(page, '@');
    if ((await mentionOf(page, agent).count()) === 0) {
        await reloadAgents(page);
        await typeInMessage(page, '@');
    }
    await mentionOf(page, agent).click();
    await expect(messageBox(page)).not.toHaveValue(/@$/);
    await messageBox(page).fill(written);
    await messageBox(page).press('@');
    await expect(mentionOf(page, agent)).toHaveAttribute('data-mention', 'held');
    await messageBox(page).fill(written);
}

export const messageBox = (page: Page) => page.getByRole('textbox', { name: 'Message' });
/** The text of the message box as Marie sees it, colours included. */
export const messageDrawn = (page: Page) => page.getByTestId('message-drawn');
export const sendButton = (page: Page) => page.getByRole('button', { name: 'Send', exact: true });

/** What typing @ offers; `kind`: agents of the conversation (`held`), still writing (`busy`), or to add (`addable`). */
export const mentions = (page: Page, kind?: 'held' | 'busy' | 'addable') =>
    page.getByTestId('mention-list').locator(kind ? `[data-mention="${kind}"]` : '[data-mention]');

export const mentionOf = (page: Page, agent: string) => page.getByTestId('mention-list').locator(`[data-agent="${agent}"]`);

/** Goes on typing at the end of the message, key by key: the list opens as it does for Marie. */
export async function typeInMessage(page: Page, text: string): Promise<void> {
    await messageBox(page).press('Control+End');
    await messageBox(page).pressSequentially(text);
}

/** Names the agent by choosing it in the list opened by typing @. */
export async function nameAgent(page: Page, agent: string): Promise<void> {
    await typeInMessage(page, '@');
    await mentionOf(page, agent).click();
    await expect(page.getByTestId('mention-list')).toHaveCount(0);
}

/** The agent that wrote each reply shown, in the order of the thread. */
export const replyAuthors = (page: Page) => agentMessages(page).evaluateAll(replies => replies.map(reply => reply.getAttribute('data-agent')));

/** Sidebar list, always shown. */
export const sidebarList = (page: Page) => page.getByRole('region', { name: 'My conversations' });

/** Open tab of the conversations page, active or archived. */
export const pageTab = (page: Page, archived: boolean) => page.getByRole('region', { name: archived ? 'Archived conversations' : 'Active conversations' });

/** Waits for the end of the reading of a batch of the tab. */
export async function waitForTab(page: Page, archived: boolean): Promise<void> {
    await expect(pageTab(page, archived)).toBeVisible();
    await expect(pageTab(page, archived).getByTestId('conversations-loading')).toHaveCount(0);
}

/** "Show more", in the sidebar: the page of all conversations, on the "Active" tab. */
export async function showAllConversations(page: Page): Promise<void> {
    await sidebarList(page).getByRole('link', { name: 'Show more' }).click();
    await expect(page).toHaveURL(/\/conversations$/);
    await waitForTab(page, false);
}

/** "Archived" tab of the conversations page. */
export async function openArchivedTab(page: Page): Promise<void> {
    await page.getByRole('tab', { name: 'Archived' }).click();
    await waitForTab(page, true);
}

/**
 * Shows "My conversations" (the sidebar, always there) or the archived conversations, which only the conversations
 * page shows, through "Show more" then its tab.
 */
export async function showConversations(page: Page, archived: boolean): Promise<void> {
    if (!archived) return expect(sidebarList(page)).toBeVisible();
    if ((await pageTab(page, true).count()) > 0) return waitForTab(page, true);
    if ((await pageTab(page, false).count()) === 0) await showAllConversations(page);
    await openArchivedTab(page);
}

/** Menu entry of the conversation shown (Rename, Archive, Unarchive). */
export async function conversationMenu(page: Page, entry: string): Promise<void> {
    await page.getByRole('button', { name: 'Conversation menu', exact: true }).click();
    await page.getByRole('menuitem', { name: entry }).click();
}

/** Waits for the end of the stream of the reply in progress (the input is then free); the conversations page has none. */
export async function waitForResponseEnd(page: Page, timeout = 60_000): Promise<void> {
    if (new URL(page.url()).pathname === '/conversations') return;
    await expect(exchanges(page)).toHaveAttribute('data-streaming', 'false', { timeout });
}

/** Sends the message written; waits until the chat has taken it (the reply stream opened, or an error shown). */
export async function sendMessage(page: Page): Promise<void> {
    await resetTrace(page);
    const sent = page.waitForResponse(r => r.url().endsWith('/ag-ui') && r.request().method() === 'POST');
    await messageBox(page).press('Enter');
    await sent;
}

/** Writes and sends a message to the only agent of the conversation, once it has replied. */
export async function sendText(page: Page, text: string): Promise<void> {
    await waitForResponseEnd(page);
    await messageBox(page).fill(text);
    await sendMessage(page);
}

export const isReplying = async (page: Page) => (await exchanges(page).getAttribute('data-streaming')) === 'true';

export function conversationIdOf(page: Page): string {
    const id = /\/conversations\/([^/?#]+)/.exec(page.url())?.[1];
    if (!id) throw new Error(`no conversation in ${page.url()}`);
    return decodeURIComponent(id);
}

/** The conversation in the sidebar list. */
export const sidebarItem = (page: Page, conversationId: string) =>
    sidebarList(page).locator(`[data-testid="conversation-item"][data-conversation-id="${conversationId}"]`);

/** The sites a link opens do not exist: the browser is served a stand-in page for each, so a tab opens on its address. */
export async function serveStandIns(page: Page, addresses: string[]): Promise<void> {
    for (const address of addresses)
        await page.context().route(`${address}**`, route => route.fulfill({ contentType: 'text/html', body: `<h1>${address}</h1>` }));
}
