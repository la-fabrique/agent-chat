// Chat browser steps: Marie names the agents her message is for by typing @ in the message box.
import { expect, type Locator, type Page } from '@playwright/test';
import {
    agentInitials,
    isReplying,
    lastAgentMessage,
    mentionOf,
    mentions,
    messageBox,
    messageDrawn,
    nameAgent,
    presentedAgents,
    sendButton,
    typeInMessage,
    userMessages,
    waitForResponseEnd
} from '../chat-page.ts';
import { type ChatWorld, Given, Then, When } from './fixtures.ts';
import { emptyMessageBox, sendWritten, writeToNamed } from './several-agents.steps.ts';

const idsOf = (chat: ChatWorld, titles: string[]) => titles.map(title => chat.agentId(title));

/** Agents offered of this kind, once the list shows. */
async function offered(page: Page, kind?: 'held' | 'addable'): Promise<(string | null)[]> {
    await expect(mentions(page).first()).toBeVisible();
    return mentions(page, kind).evaluateAll(options => options.map(option => option.getAttribute('data-agent')));
}

/** The titles of the agents the text of the message names, in the order the scenario declares the agents. */
async function titlesNamed(chat: ChatWorld, page: Page): Promise<string[]> {
    const text = await messageBox(page).inputValue();
    return [...chat.agents.keys()].filter(title => text.includes(`@${title}`));
}

async function startReply(chat: ChatWorld, title: string): Promise<void> {
    const page = await chat.page('Marie');
    await chat.behave(title, 'slow');
    await writeToNamed(chat, page, 'When is the next payday?', [title]);
    await expect(lastAgentMessage(page).getByTestId('reply')).toContainText('Let me check');
}

const name = async (chat: ChatWorld, title: string) => nameAgent(await chat.page('Marie'), chat.agentId(title));

const type = async (chat: ChatWorld, text: string) => typeInMessage(await chat.page('Marie'), text);

async function typeAndSend(chat: ChatWorld, text: string): Promise<void> {
    const page = await chat.page('Marie');
    await typeInMessage(page, text);
    await sendWritten(chat, await titlesNamed(chat, page));
}

Given('the message box is empty', ({ chat }) => emptyMessageBox(chat));

Given('Marie has typed {string} in the message box', async ({ chat }, text: string) => {
    await emptyMessageBox(chat);
    await typeInMessage(await chat.page('Marie'), text);
});

Given('Marie has named the {string} agent by typing @', ({ chat }, title: string) => name(chat, title));

Given('Marie has named the {string} and {string} agents by typing @', async ({ chat }, first: string, second: string) => {
    for (const agent of idsOf(chat, [first, second])) await nameAgent(await chat.page('Marie'), agent);
});

Given('Marie has named the {string} agent alone in her last message, and it has replied', async ({ chat }, title: string) => {
    const page = await chat.page('Marie');
    await writeToNamed(chat, page, 'And over two weeks?', [title]);
    await waitForResponseEnd(page);
    await expect(messageBox(page)).toHaveValue(`@${title} `);
});

Given('Marie has named the {string} agent alone in her last message, and it is still replying', ({ chat }, title: string) => startReply(chat, title));

Given('the {string} agent is writing its reply', ({ chat }, title: string) => startReply(chat, title));

When('Marie types {string} in the message box', ({ chat }, text: string) => type(chat, text));

When('Marie types {string} without choosing in the list, and sends it', ({ chat }, text: string) => typeAndSend(chat, text));

When('Marie goes on typing {string}', ({ chat }, text: string) => type(chat, text));

When('Marie goes on typing {string} and sends it', ({ chat }, text: string) => typeAndSend(chat, text));

When('Marie names the {string} agent by typing @', ({ chat }, title: string) => name(chat, title));

When('Marie chooses the {string} agent with the arrows and Enter', async ({ chat }, title: string) => {
    const page = await chat.page('Marie');
    const agent = chat.agentId(title);
    const position = (await offered(page)).indexOf(agent);
    expect(position, `the "${title}" agent is not the first offered: the arrows are needed`).toBeGreaterThan(0);
    for (let i = 0; i < position; i++) await messageBox(page).press('ArrowDown');
    await expect(mentionOf(page, agent)).toHaveAttribute('data-highlighted');
    await messageBox(page).press('Enter');
    await expect(messageBox(page)).toHaveValue(`@${title} `);
});

When('Marie chooses to add the {string} agent', async ({ chat }, title: string) => {
    const page = await chat.page('Marie');
    await expect(mentionOf(page, chat.agentId(title))).toHaveAttribute('data-mention', 'addable');
    await mentionOf(page, chat.agentId(title)).click();
});

When('Marie erases {string} from her message', async ({ chat }, erased: string) => {
    const box = messageBox(await chat.page('Marie'));
    const start = (await box.inputValue()).indexOf(erased);
    expect(start, `"${erased}" is not in the message`).toBeGreaterThanOrEqual(0);
    await box.evaluate((el, [from, to]) => (el as HTMLTextAreaElement).setSelectionRange(from ?? 0, to ?? 0), [start, start + erased.length]);
    await box.press('Backspace');
});

When('Marie erases one letter', async ({ chat }) => {
    await messageBox(await chat.page('Marie')).press('Backspace');
});

When('Marie erases one letter after {string}', async ({ chat }, before: string) => {
    const box = messageBox(await chat.page('Marie'));
    const cursor = (await box.inputValue()).indexOf(before) + before.length;
    await box.evaluate((el, at) => (el as HTMLTextAreaElement).setSelectionRange(at, at), cursor);
    await box.press('Backspace');
});

When('the {string} agent finishes its reply', async ({ chat }, title: string) => {
    const page = await chat.page('Marie');
    expect(await isReplying(page)).toBe(true);
    await waitForResponseEnd(page);
    await expect(lastAgentMessage(page)).toHaveAttribute('data-agent', chat.agentId(title));
    // The reply ended, the chat could still put names back in the message box.
    await expect(page.getByRole('button', { name: 'Regenerate the reply' }).last()).toBeEnabled();
    await page.waitForTimeout(500);
});

Then('she is offered the {string} agent only', async ({ chat }, title: string) => {
    expect(await offered(await chat.page('Marie'))).toEqual(idsOf(chat, [title]));
});

Then('she is offered the {string} and {string} agents', async ({ chat }, first: string, second: string) => {
    expect(await offered(await chat.page('Marie'), 'held')).toEqual(idsOf(chat, [first, second]));
});

Then('she is offered the {string} agent to add, but not the {string} agent', async ({ chat }, addable: string, held: string) => {
    const page = await chat.page('Marie');
    expect(await offered(page, 'addable')).toContain(chat.agentId(addable));
    expect(await offered(page)).not.toContain(chat.agentId(held));
});

Then('she sees the {string} agent in the list but cannot choose it', async ({ chat }, title: string) => {
    const page = await chat.page('Marie');
    const option = mentionOf(page, chat.agentId(title));
    await expect(option).toBeVisible();
    await expect(option).toHaveAttribute('aria-disabled', 'true');
    const text = await messageBox(page).inputValue();
    await option.click({ force: true });
    await expect(messageBox(page)).toHaveValue(text);
    expect(await offered(page, 'held')).not.toContain(chat.agentId(title));
});

Then('she is told the {string} agent is still writing its reply', async ({ chat }, title: string) => {
    await expect((await chat.page('Marie')).getByTestId('busy-named')).toHaveText(`${title} is still writing its reply`);
});

Then('she can send her message', async ({ chat }) => {
    await expect(sendButton(await chat.page('Marie'))).toBeEnabled();
});

/** Neither the button nor Enter sends the message, which stays in the message box. */
async function cannotSend(chat: ChatWorld): Promise<void> {
    const page = await chat.page('Marie');
    const [text, sent] = [await messageBox(page).inputValue(), await userMessages(page).count()];
    await expect(sendButton(page)).toBeDisabled();
    await messageBox(page).press('Enter');
    await expect(page.getByTestId('none-named')).toBeVisible();
    expect((await messageBox(page).inputValue()).trim()).toBe(text.trim());
    await expect(userMessages(page)).toHaveCount(sent);
}

Then('she cannot send her message', ({ chat }) => cannotSend(chat));

Then('she cannot send her message, neither with the button nor with Enter', ({ chat }) => cannotSend(chat));

Then('the conversation holds the {string}, {string} and {string} agents', async ({ chat }, first: string, second: string, third: string) => {
    const page = await chat.page('Marie');
    await expect.poll(() => presentedAgents(page)).toEqual(idsOf(chat, [first, second, third]));
});

Then('the conversation holds only the {string} and {string} agents', async ({ chat }, first: string, second: string) => {
    expect(await presentedAgents(await chat.page('Marie'))).toEqual(idsOf(chat, [first, second]));
});

/** The name stands out in the colour the agent bears in the header. */
async function standsOut(chat: ChatWorld, within: Locator, name: string, title: string): Promise<void> {
    const mention = within.getByTestId('mention').and(within.locator(`[data-agent="${chat.agentId(title)}"]`));
    await expect(mention).toHaveText(name);
    const color = (element: Locator) => element.evaluate(el => getComputedStyle(el).color);
    const shown = await color(mention);
    expect(shown).toBe(await color(agentInitials(within.page(), chat.agentId(title))));
    expect(shown).not.toBe(await color(within));
}

Then('{string} stands out in the message box in the colour of the {string} agent', async ({ chat }, name: string, title: string) => {
    await standsOut(chat, messageDrawn(await chat.page('Marie')), name, title);
});

Then('{string} stands out in her message in the colour of the {string} agent', async ({ chat }, name: string, title: string) => {
    await standsOut(chat, userMessages(await chat.page('Marie')).last(), name, title);
});

Then('no name stands out in the message box', async ({ chat }) => {
    const drawn = messageDrawn(await chat.page('Marie'));
    await expect(drawn).toContainText(await messageBox(await chat.page('Marie')).inputValue());
    await expect(drawn.getByTestId('mention')).toHaveCount(0);
});

Then('she is offered the {string} agent, but not the {string} agent', async ({ chat }, title: string, left: string) => {
    const agents = await offered(await chat.page('Marie'));
    expect(agents).toContain(chat.agentId(title));
    expect(agents).not.toContain(chat.agentId(left));
});

Given('the {string} agent is declared and deployed with the description {string}', async ({ chat }, title: string, description: string) => {
    await chat.deployAgent(title, { description });
});

When('Marie clicks {string} in the message box', async ({ chat }, name: string) => {
    await messageDrawn(await chat.page('Marie'))
        .getByText(name, { exact: true })
        .click();
});

When('Marie removes the {string} agent from her message', async ({ chat }, title: string) => {
    const page = await chat.page('Marie');
    await page.getByRole('button', { name: `Remove ${title} from the message` }).click();
    await expect(page.getByTestId('mention-card')).toHaveCount(0);
    await expect(messageBox(page)).toBeFocused();
});

Then('she sees the {string} agent described as {string}', async ({ chat }, title: string, description: string) => {
    const card = (await chat.page('Marie')).getByTestId('mention-card');
    await expect(card.getByRole('heading', { name: title })).toBeVisible();
    await expect(card).toContainText(description);
});
