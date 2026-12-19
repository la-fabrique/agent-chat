// Chat browser steps: writing to an agent and following its reply, piece by piece, to its end or its failure.
import { expect, type Page } from '@playwright/test';
import { FULL_REPLY } from '../../../dev-test-agent/steps/clients/agent-mock.ts';
import {
    conversationIdOf,
    ensureAgent,
    lastAgentMessage,
    presentedAgents,
    readTrace,
    responseText,
    sendText,
    sidebarItem,
    waitForResponseEnd
} from '../chat-page.ts';
import { type ChatWorld, Given, Then, When } from './fixtures.ts';

export const QUESTION = 'How many days of leave do I have left?';

/** Writes to the agent, in the conversation shown if it talks with it, else in a new one. */
export async function writeTo(chat: ChatWorld, title: string, text: string): Promise<Page> {
    const page = await chat.page('Marie');
    await ensureAgent(page, chat.agentId(title));
    await sendText(page, text);
    chat.lastSent = text;
    // The conversation takes its address once the chat saved it, when the agent starts its reply.
    await expect(page).toHaveURL(/\/conversations\//);
    const id = conversationIdOf(page);
    if (!chat.conversations.includes(id)) chat.conversations.push(id);
    return page;
}

/** A conversation whose first message is the text, with the agent's whole reply. */
export async function haveConversation(chat: ChatWorld, title: string, text: string): Promise<Page> {
    const page = await writeTo(chat, title, text);
    await waitForResponseEnd(page);
    await expect(lastAgentMessage(page).getByTestId('reply')).toHaveText(FULL_REPLY);
    return page;
}

Given('Marie has a conversation with the {string} agent', async ({ chat }, title: string) => {
    await haveConversation(chat, title, QUESTION);
});

Given('Marie has a conversation titled {string}', async ({ chat }, text: string) => {
    const page = await haveConversation(chat, [...chat.agents.keys()][0] ?? '', text);
    // Untitled, a conversation takes its first message as title.
    await expect(sidebarItem(page, chat.conversation).getByTestId('conversation-title')).toHaveText(text);
});

When('Marie writes {string} to the {string} agent', async ({ chat }, text: string, title: string) => {
    await writeTo(chat, title, text);
});

Then('the {string} agent replies in a new conversation', async ({ chat }, title: string) => {
    const page = await chat.page('Marie');
    await waitForResponseEnd(page);
    await expect(lastAgentMessage(page).getByTestId('reply')).toHaveText(FULL_REPLY);
    expect(await presentedAgents(page)).toEqual([chat.agentId(title)]);
    await expect(page.getByTestId('user-text')).toHaveText([chat.lastSent ?? '']);
});

Then('she sees the reply grow as the agent writes it', async ({ chat }) => {
    const page = await chat.page('Marie');
    await waitForResponseEnd(page);
    expect(await responseText(lastAgentMessage(page))).toBe(FULL_REPLY);
    const shown = (await readTrace(page)).map(s => s.text).filter(text => text && text !== FULL_REPLY);
    expect(shown.length, 'no partial reply was shown').toBeGreaterThan(0);
    for (const partial of shown) expect(FULL_REPLY.startsWith(partial), `"${partial}" is not a start of the reply`).toBe(true);
});

Then('she sees in the conversation that the agent failed', async ({ chat }) => {
    const page = await chat.page('Marie');
    await waitForResponseEnd(page);
    await expect(lastAgentMessage(page).getByTestId('reply-failure')).toBeVisible();
});
