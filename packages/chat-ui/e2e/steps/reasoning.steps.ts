// Chat browser steps: what the agent thinks before it replies, its line in the conversation, opened or folded.
import { expect, type Page } from '@playwright/test';
import { AFTER_REASONING, type Behaviour } from '../../../dev-test-agent/steps/clients/agent-mock.ts';
import { waitForResponseEnd } from '../chat-page.ts';
import { type ChatWorld, Given, Then, When } from './fixtures.ts';
import { writeTo } from './write.steps.ts';

const reasoningLine = (page: Page) => page.getByTestId('reasoning');
const toggle = (page: Page) => reasoningLine(page).getByRole('button').first();

const behaviours: [string, Behaviour][] = [
    ['the {string} agent thinks before it replies', 'think'],
    ['the {string} agent thinks slowly', 'think-slowly']
];
for (const [phrase, behaviour] of behaviours) {
    Given(phrase, async ({ chat }, title: string) => {
        await chat.behave(title, behaviour);
    });
}

Given('the {string} agent has thought in its reply to Marie', async ({ chat }, title: string) => {
    await chat.behave(title, 'think');
    const page = await writeTo(chat, title, 'Can I take three weeks off in August?');
    await waitForResponseEnd(page);
    await expect(page.getByTestId('reply').filter({ hasText: AFTER_REASONING })).toBeVisible();
});

async function writeUntilThinking(chat: ChatWorld, text: string, title: string): Promise<void> {
    const page = await writeTo(chat, title, text);
    await expect(reasoningLine(page)).toBeVisible();
}
Given('Marie has written {string} to the {string} agent, which thinks', async ({ chat }, text: string, title: string) => {
    await writeUntilThinking(chat, text, title);
});
When('Marie writes {string} to the {string} agent, which thinks', async ({ chat }, text: string, title: string) => {
    await writeUntilThinking(chat, text, title);
});

When('Marie opens the reasoning of the agent', async ({ chat }) => {
    const page = await chat.page('Marie');
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
});

Then('Marie sees the reasoning of the agent done, before the reply of the {string} agent', async ({ chat }, _title: string) => {
    const page = await chat.page('Marie');
    await expect(reasoningLine(page)).toHaveAttribute('data-reasoning-state', 'thought');
    await expect(reasoningLine(page).getByTestId('reasoning-label')).toHaveText('Thought');
    const reply = page.getByTestId('reply').filter({ hasText: AFTER_REASONING });
    await expect(reply).toBeVisible();
    const replyFollows = await reasoningLine(page).evaluate(
        (reasoning, after) => after !== null && (reasoning.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
        await reply.elementHandle()
    );
    expect(replyFollows, 'the reasoning does not come before the reply').toBe(true);
});

Then('Marie sees the reasoning of the agent done', async ({ chat }) => {
    await expect(reasoningLine(await chat.page('Marie'))).toHaveAttribute('data-reasoning-state', 'thought');
});

Then('Marie sees the agent thinking', async ({ chat }) => {
    const page = await chat.page('Marie');
    await expect(reasoningLine(page)).toHaveAttribute('data-reasoning-state', 'thinking');
    await expect(reasoningLine(page).getByTestId('reasoning-label')).toHaveText('Thinking…');
    // Followed again from its start, a reopened reply meets the reasoning it already shows: it stays one line.
    await expect(reasoningLine(page)).toHaveCount(1);
});

Then('she reads {string}', async ({ chat }, text: string) => {
    await expect((await chat.page('Marie')).getByTestId('reasoning-text')).toHaveText(text);
});

Then('she reads {string} once the agent has thought', async ({ chat }, text: string) => {
    const page = await chat.page('Marie');
    await expect(reasoningLine(page)).toHaveAttribute('data-reasoning-state', 'thought', { timeout: 30_000 });
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('reasoning-text')).toHaveText(text);
});

Then('the reasoning of the agent is folded', async ({ chat }) => {
    const page = await chat.page('Marie');
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('reasoning-text')).toHaveCount(0);
});
