// Chat browser steps: the actions the agent runs while it replies, their lines in the conversation, opened or folded.
import { expect, type Locator, type Page } from '@playwright/test';
import { AFTER_ACTIONS, type Behaviour } from '../../../dev-test-agent/steps/clients/agent-mock.ts';
import { lastAgentMessage, sendText, waitForResponseEnd } from '../chat-page.ts';
import { type ChatWorld, Given, Then, When } from './fixtures.ts';
import { writeTo } from './write.steps.ts';

/** The line of the action, whatever its state says after its label. */
const actionLine = (page: Page, label: string) => page.getByTestId('action').filter({ has: page.getByTestId('action-label').getByText(label) });
const toggle = (line: Locator) => line.getByRole('button').first();

const behaviours: [string, Behaviour][] = [
    ['the {string} agent reads the leave balance before it replies', 'act'],
    ['the {string} agent reads the leave balance slowly', 'act-slowly'],
    ['the {string} agent reads the leave balance without telling what it got back, before it replies', 'act-no-result'],
    ['the {string} agent reads the leave balance in the middle of a message it goes on with after', 'act-in-message'],
    ['the {string} agent fails while it reads the leave balance', 'act-fail'],
    ['the {string} agent reads the leave balance, the team calendar and the leave policy before it replies', 'act-three'],
    ['the {string} agent reads the leave balance, then the team calendar, slowly', 'act-twice-slowly']
];
for (const [phrase, behaviour] of behaviours) {
    Given(phrase, async ({ chat }, title: string) => {
        await chat.behave(title, behaviour);
    });
}

Given(
    'the {string} agent reads the leave balance, then asks {string} with the choices {string} and {string}',
    async ({ chat }, title: string, question: string, first: string, second: string) => {
        await chat.behave(title, 'act-then-ask', { question, choices: [first, second] });
    }
);

Given('the {string} agent has read the leave balance in its reply to Marie', async ({ chat }, title: string) => {
    await chat.behave(title, 'act');
    const page = await writeTo(chat, title, 'How many days of leave do I have left?');
    await waitForResponseEnd(page);
    await expect(page.getByTestId('reply').filter({ hasText: AFTER_ACTIONS })).toBeVisible();
});

// The agent numbers its calls afresh on every run: both actions come under the same call id.
Given('the {string} agent has read the leave balance in each of its two replies to Marie', async ({ chat }, title: string) => {
    await chat.behave(title, 'act');
    const page = await writeTo(chat, title, 'How many days of leave do I have left?');
    await sendText(page, 'And next year?');
    await waitForResponseEnd(page);
    await expect(page.getByTestId('reply').filter({ hasText: AFTER_ACTIONS })).toHaveCount(2);
    await expect(page.getByTestId('action')).toHaveCount(2);
});

async function writeUntilAction(chat: ChatWorld, text: string, title: string): Promise<void> {
    const page = await writeTo(chat, title, text);
    await expect(page.getByTestId('action').first()).toBeVisible();
}
Given('Marie has written {string} to the {string} agent, which runs an action', async ({ chat }, text: string, title: string) => {
    await writeUntilAction(chat, text, title);
});
When('Marie writes {string} to the {string} agent, which runs an action', async ({ chat }, text: string, title: string) => {
    await writeUntilAction(chat, text, title);
});

async function open(chat: ChatWorld, label: string): Promise<void> {
    const line = actionLine(await chat.page('Marie'), label);
    await toggle(line).click();
    await expect(toggle(line)).toHaveAttribute('aria-expanded', 'true');
}
When('Marie opens the action {string} of the first reply', async ({ chat }, label: string) => {
    const line = actionLine(await chat.page('Marie'), label).first();
    await toggle(line).click();
    await expect(toggle(line)).toHaveAttribute('aria-expanded', 'true');
});

Then('the action {string} of the second reply is folded', async ({ chat }, label: string) => {
    const line = actionLine(await chat.page('Marie'), label).nth(1);
    await expect(toggle(line)).toHaveAttribute('aria-expanded', 'false');
    await expect(line.locator('pre')).toHaveCount(0);
});

Given('Marie has opened the action {string}', async ({ chat }, label: string) => {
    await open(chat, label);
});
When('Marie opens the action {string}', async ({ chat }, label: string) => {
    await open(chat, label);
});

async function expectState(chat: ChatWorld, label: string, state: string): Promise<void> {
    await expect(actionLine(await chat.page('Marie'), label)).toHaveAttribute('data-action-state', state);
}

Then('Marie sees the action {string} done, before the reply of the {string} agent', async ({ chat }, label: string, _title: string) => {
    const page = await chat.page('Marie');
    await expectState(chat, label, 'done');
    const reply = page.getByTestId('reply').filter({ hasText: AFTER_ACTIONS });
    await expect(reply).toBeVisible();
    const replyFollows = await actionLine(page, label).evaluate(
        (action, after) => after !== null && (action.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
        await reply.elementHandle()
    );
    expect(replyFollows, 'the action does not come before the reply').toBe(true);
});

Then('Marie sees the action {string} done', async ({ chat }, label: string) => {
    await expectState(chat, label, 'done');
});

Then('Marie sees the action {string} running', async ({ chat }, label: string) => {
    await expectState(chat, label, 'running');
    // Followed again from its start, a reopened reply meets the action it already shows: it stays one line.
    await expect(actionLine(await chat.page('Marie'), label)).toHaveCount(1);
});

Then('Marie sees the action {string} that did not work', async ({ chat }, label: string) => {
    const page = await chat.page('Marie');
    await expectState(chat, label, 'failed');
    await expect(actionLine(page, label).getByTestId('action-label')).toHaveText(`${label}, didn't work`);
    await expect(lastAgentMessage(page).getByTestId('reply-failure')).toBeVisible();
});

Then('Marie sees the action {string} interrupted', async ({ chat }, label: string) => {
    await expectState(chat, label, 'interrupted');
    await expect(actionLine(await chat.page('Marie'), label).getByTestId('action-label')).toHaveText(`${label}, interrupted`);
});

Then(
    'Marie sees one line {string} that opens to {string}, {string} and {string}',
    async ({ chat }, line: string, first: string, second: string, third: string) => {
        const page = await chat.page('Marie');
        await waitForResponseEnd(page);
        const run = page.getByTestId('action-run');
        await expect(run).toHaveCount(1);
        await run.getByRole('button', { name: line, exact: true }).click();
        await expect(run.getByTestId('action-label')).toHaveText([first, second, third]);
    }
);

Then('she sees that the agent sent {string} and got back {string}', async ({ chat }, input: string, result: string) => {
    const panel = (await chat.page('Marie')).getByTestId('action').locator('pre');
    await expect(panel).toHaveText([input, result]);
});

Then('she still sees what the agent sent for {string} once the line reads {string}', async ({ chat }, label: string, line: string) => {
    const page = await chat.page('Marie');
    const run = page.getByTestId('action-run');
    await expect(run.getByRole('button', { name: line, exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(toggle(actionLine(page, label))).toHaveAttribute('aria-expanded', 'true');
    await expect(actionLine(page, label).locator('pre').first()).toHaveText('{"employee":"marie"}');
});

Then('the action {string} is folded', async ({ chat }, label: string) => {
    const line = actionLine(await chat.page('Marie'), label);
    await expect(toggle(line)).toHaveAttribute('aria-expanded', 'false');
    await expect(line.locator('pre')).toHaveCount(0);
});
