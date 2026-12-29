// Chat browser steps: a conversation with several agents. Marie adds agents to it, names the ones her message is for,
// and reads each reply under the name of the agent that wrote it.
import { expect, type Page } from '@playwright/test';
import { FULL_REPLY, saidTo } from '../../../dev-test-agent/steps/clients/agent-mock.ts';
import {
    addAgent,
    agentMessages,
    chooseAgent,
    conversationAgents,
    conversationIdOf,
    isReplying,
    messageBox,
    nameAgent,
    otherAgents,
    replyAuthors,
    sendMessage,
    typeInMessage,
    userMessages,
    waitForResponseEnd
} from '../chat-page.ts';
import { type ChatWorld, Given, Then, When } from './fixtures.ts';
import { QUESTION } from './write.steps.ts';

/** Starts a new conversation with the agents, the first one chosen in the welcome, the others added to it. */
async function startWith(chat: ChatWorld, titles: string[]): Promise<Page> {
    const page = await chat.page('Marie');
    const [first, ...others] = titles.map(title => chat.agentId(title));
    await chooseAgent(page, first ?? '');
    chat.lastNamed = [];
    for (const agent of others) await addAgent(page, agent);
    return page;
}

/**
 * Empties the message box. Once the agents have replied, the chat puts back the names of the last message: they are
 * waited for, or they would come after.
 */
export async function emptyMessageBox(chat: ChatWorld): Promise<void> {
    const page = await chat.page('Marie');
    if (!(await isReplying(page))) await expect(messageBox(page)).toHaveValue(chat.lastNamed.map(title => `@${title} `).join(''));
    await messageBox(page).fill('');
}

/** Sends the message written in the conversation shown, and keeps what it says and whom it names. */
export async function sendWritten(chat: ChatWorld, titles: string[]): Promise<void> {
    const page = await chat.page('Marie');
    chat.lastSent = (await messageBox(page).inputValue()).trim();
    chat.lastNamed = titles;
    await sendMessage(page);
    await expect(page).toHaveURL(/\/conversations\//);
    const id = conversationIdOf(page);
    if (!chat.conversations.includes(id)) chat.conversations.push(id);
}

/** Writes to the agents, named in the message, in the conversation shown. */
export async function writeToNamed(chat: ChatWorld, page: Page, text: string, titles: string[]): Promise<void> {
    await waitForResponseEnd(page);
    await emptyMessageBox(chat);
    for (const title of titles) await nameAgent(page, chat.agentId(title));
    await typeInMessage(page, text);
    await sendWritten(chat, titles);
}

/** The agents that replied to Marie's last message, in the order of the thread, once every reply ended. */
async function authorsOfLastReplies(chat: ChatWorld, count: number): Promise<(string | null)[]> {
    const page = await chat.page('Marie');
    await waitForResponseEnd(page);
    await expect(agentMessages(page).getByTestId('reply').last()).toHaveText(FULL_REPLY);
    return (await replyAuthors(page)).slice(-count);
}

Given('Marie has a conversation with the {string} and {string} agents', async ({ chat }, first: string, second: string) => {
    const page = await startWith(chat, [first, second]);
    await writeToNamed(chat, page, QUESTION, [first, second]);
    await waitForResponseEnd(page);
    await expect(agentMessages(page).getByTestId('reply')).toHaveText([FULL_REPLY, FULL_REPLY]);
});

When('Marie writes {string} to the {string} and {string} agents', async ({ chat }, text: string, first: string, second: string) => {
    await writeToNamed(chat, await startWith(chat, [first, second]), text, [first, second]);
});

When('Marie writes {string} to the {string} agent in that conversation', async ({ chat }, text: string, title: string) => {
    await writeToNamed(chat, await chat.page('Marie'), text, [title]);
});

When('Marie writes {string} to the {string} and {string} agents in that conversation', async ({ chat }, text: string, first: string, second: string) => {
    await writeToNamed(chat, await chat.page('Marie'), text, [first, second]);
});

When('Marie adds the {string} agent to that conversation', async ({ chat }, title: string) => {
    await addAgent(await chat.page('Marie'), chat.agentId(title));
});

Given('Marie has added the {string} agent to that conversation', async ({ chat }, title: string) => {
    await addAgent(await chat.page('Marie'), chat.agentId(title));
});

Then('only the {string} agent replies', async ({ chat }, title: string) => {
    const page = await chat.page('Marie');
    const before = await agentMessages(page).count();
    expect(await authorsOfLastReplies(chat, 1)).toEqual([chat.agentId(title)]);
    await expect(agentMessages(page)).toHaveCount(before);
    for (const other of [...chat.agents.keys()].filter(held => held !== title)) {
        const asked = (await chat.runsOf(other)).map(run => saidTo(run.messages).at(-1));
        expect(asked, `the "${other}" agent was asked`).not.toContain(chat.lastSent);
    }
});

Then('the {string} and {string} agents each reply under their own name', async ({ chat }, first: string, second: string) => {
    expect(await authorsOfLastReplies(chat, 2)).toEqual([chat.agentId(first), chat.agentId(second)]);
    const names = (await chat.page('Marie')).getByTestId('reply-agent');
    expect((await names.allInnerTexts()).slice(-2)).toEqual([first, second]);
});

Then('the two replies keep the order in which Marie named the agents', async ({ chat }) => {
    expect(await authorsOfLastReplies(chat, 2)).toEqual(chat.lastNamed.map(title => chat.agentId(title)));
});

Then('the {string} and {string} agents each reply in a new conversation, under their own name', async ({ chat }, first: string, second: string) => {
    expect(await authorsOfLastReplies(chat, 2)).toEqual([chat.agentId(first), chat.agentId(second)]);
    const page = await chat.page('Marie');
    await expect(page.getByTestId('reply-agent')).toHaveText([first, second]);
    await expect(page.getByTestId('user-text')).toHaveText([chat.lastSent ?? '']);
    expect(chat.conversations).toHaveLength(1);
});

Then('the {string} agent receives the earlier messages of the conversation with the new one', async ({ chat }, title: string) => {
    const page = await chat.page('Marie');
    await waitForResponseEnd(page);
    // What Marie reads above her last message, in the order of the thread: her messages and the agents' replies.
    const shown = await page.locator('[data-testid="user-text"], [data-testid="reply"]').allInnerTexts();
    const asked = shown.slice(0, shown.lastIndexOf(chat.lastSent ?? '') + 1);
    expect(asked.length).toBeGreaterThanOrEqual(3);
    await expect(userMessages(page)).toHaveCount(2);
    expect(saidTo((await chat.runsOf(title)).at(-1)?.messages ?? [])).toEqual(asked);
});

Then('she sees that the conversation holds the {string} and {string} agents', async ({ chat }, first: string, second: string) => {
    await expect(conversationAgents(await chat.page('Marie'))).toHaveText([first, second]);
});

Then(
    'the header shows the {string}, {string} and {string} agents, then {string}',
    async ({ chat }, first: string, second: string, third: string, others: string) => {
        const page = await chat.page('Marie');
        await expect(conversationAgents(page)).toHaveText([first, second, third]);
        await expect(otherAgents(page)).toHaveText(others);
    }
);

Given(
    'Marie has started a conversation with the {string} and {string} agents by writing to the {string} agent only',
    async ({ chat }, first: string, second: string, written: string) => {
        await writeToNamed(chat, await startWith(chat, [first, second]), QUESTION, [written]);
        await waitForResponseEnd(await chat.page('Marie'));
    }
);

When('Marie writes to the {string}, {string} and {string} agents in that conversation', async ({ chat }, first: string, second: string, third: string) => {
    const page = await chat.page('Marie');
    const titles = [first, second, third];
    for (const title of titles) await addAgent(page, chat.agentId(title));
    await writeToNamed(chat, page, QUESTION, titles);
});

Then('the conversation holds only the {string} agent', async ({ chat }, title: string) => {
    await expect(conversationAgents(await chat.page('Marie'))).toHaveText([title]);
});
