// Chat browser steps: the agent's question with its choices in the conversation, and Marie's answer.
import { expect, type Page } from '@playwright/test';
import { AFTER_ANSWER } from '../../../dev-test-agent/steps/clients/agent-mock.ts';
import { lastAgentMessage, waitForResponseEnd } from '../chat-page.ts';
import { type ChatWorld, Given, Then, When } from './fixtures.ts';
import { writeTo } from './write.steps.ts';

const BOOKING = { question: 'Book leave from Dec 12 to Dec 16?', choices: ['Confirm', 'Cancel'] };

/** The agent's message that carries the question. */
const questionMessage = (page: Page, question: string) =>
    page.getByTestId('agent-message').filter({ has: page.getByTestId('reply').filter({ hasText: question }) });

/** The agent asks its question in a new conversation, still shown. */
async function ask(chat: ChatWorld, title: string, question: string, choices: string[]): Promise<Page> {
    await chat.behave(title, 'ask', { question, choices });
    const page = await writeTo(chat, title, 'Book me the week of the 12th');
    await waitForResponseEnd(page);
    await expect(questionMessage(page, question).getByTestId('question-choices')).toBeVisible();
    return page;
}

async function answer(page: Page, choice: string): Promise<void> {
    await lastAgentMessage(page).getByRole('button', { name: choice, exact: true }).click();
    await waitForResponseEnd(page);
}

Given(
    'the {string} agent asks {string} with the choices {string} and {string}',
    async ({ chat }, title: string, question: string, first: string, second: string) => {
        await chat.behave(title, 'ask', { question, choices: [first, second] });
    }
);

Given(
    'the {string} agent has asked Marie {string} with the choices {string} and {string}',
    async ({ chat }, title: string, question: string, first: string, second: string) => {
        await ask(chat, title, question, [first, second]);
    }
);

Given('Marie has answered {string} to the question of the {string} agent', async ({ chat }, choice: string, title: string) => {
    const page = await ask(chat, title, BOOKING.question, BOOKING.choices);
    await page.getByRole('button', { name: choice, exact: true }).click();
    await waitForResponseEnd(page);
    await expect(lastAgentMessage(page).getByTestId('reply')).toHaveText(AFTER_ANSWER);
});

When('Marie answers {string}', async ({ chat }, choice: string) => {
    await answer(await chat.page('Marie'), choice);
});

Then('Marie sees the question {string} with the choices {string} and {string}', async ({ chat }, question: string, first: string, second: string) => {
    const page = await chat.page('Marie');
    await waitForResponseEnd(page);
    const choices = questionMessage(page, question).getByTestId('question-choices').getByRole('button');
    await expect(choices).toHaveText([first, second]);
});

Then('Marie sees the question {string} with her answer {string}', async ({ chat }, question: string, choice: string) => {
    const page = await chat.page('Marie');
    await expect(questionMessage(page, question).getByTestId('question-answer')).toContainText(choice);
    await expect(questionMessage(page, question).getByTestId('question-choices')).toHaveCount(0);
});

Then('the {string} agent receives the answer {string}', async ({ chat }, title: string, choice: string) => {
    const last = (await chat.runsOf(title)).at(-1)?.messages.at(-1);
    expect(last?.role).toBe('tool');
    expect(last?.content).toBe(choice);
});

Then('the {string} agent goes on with its reply', async ({ chat }, _title: string) => {
    const page = await chat.page('Marie');
    await expect(lastAgentMessage(page).getByTestId('reply')).toHaveText(AFTER_ANSWER);
});

Then('Marie can no longer answer the question', async ({ chat }) => {
    const page = await chat.page('Marie');
    await expect(page.getByTestId('question-choices')).toHaveCount(0);
});
