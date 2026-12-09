// Chat browser steps: Marie dictates her message through the browser's speech recognition (a double, see
// speech-double.ts), reads it in the message box, and sends it, or lets the chat send it as soon as she stops.
import { expect, type Page } from '@playwright/test';
import { ensureAgent, sendText, signIn, signOut } from '../chat-page.ts';
import { type SpeechSetup, say, setUpSpeech, speechRecord } from '../speech-double.ts';
import { type ChatWorld, Given, Then, When } from './fixtures.ts';

const messageBox = (page: Page) => page.getByRole('textbox', { name: 'Message' });
const microphone = (page: Page) => page.getByTestId('dictation-start');
const listeningNotice = (page: Page) => page.getByTestId('dictation-listening');
const problem = (page: Page) => page.getByTestId('dictation-problem');

/** Runs the agents of the scenario received before Marie dictated: what follows must not have reached them. */
const runsBefore = new WeakMap<ChatWorld, number>();

const firstAgent = (chat: ChatWorld) => [...chat.agents.keys()][0] ?? '';

async function setUp(chat: ChatWorld, change: Partial<SpeechSetup>): Promise<void> {
    await setUpSpeech(await chat.page('Marie'), change);
}

async function clickMicrophone(chat: ChatWorld): Promise<Page> {
    const page = await chat.page('Marie');
    runsBefore.set(chat, (await chat.runsOf(firstAgent(chat))).length);
    await microphone(page).click();
    return page;
}

/** The microphone on: the chat listens on the computer, in the browser's language, words as they come. */
async function turnOnMicrophone(chat: ChatWorld): Promise<Page> {
    const page = await clickMicrophone(chat);
    await expect(listeningNotice(page)).toBeVisible();
    const language = await page.evaluate(() => navigator.language);
    const listening = (await speechRecord(page)).listenings.at(-1);
    expect(listening).toEqual({ lang: language, processLocally: true, continuous: true, interimResults: true, on: true });
    return page;
}

async function speak(page: Page, text: string): Promise<void> {
    const words = text.split(' ');
    await say(page, words.slice(0, Math.ceil(words.length / 2)).join(' '), false);
    await say(page, text, true);
}

async function turnOffMicrophone(page: Page): Promise<void> {
    await page.getByTestId('dictation-stop').click();
    await expect(listeningNotice(page)).toHaveCount(0);
}

async function dictate(chat: ChatWorld, text: string): Promise<Page> {
    const page = await turnOnMicrophone(chat);
    await speak(page, text);
    await turnOffMicrophone(page);
    return page;
}

/** The choice of the dictation settings, as the chat shows it once read from Marie's account. */
async function sendWhenStopsChoice(page: Page) {
    await page.getByTestId('dictation-settings').click();
    const choice = page.getByTestId('send-when-dictation-stops');
    await expect(choice).toBeEnabled();
    return choice;
}

/** Through the chat itself: the browser is the one that reaches the sign-in, the way Marie does. */
async function chooseSendWhenStops(page: Page, send: boolean): Promise<void> {
    const choice = await sendWhenStopsChoice(page);
    if ((await choice.getAttribute('aria-checked')) !== String(send)) {
        const saved = page.waitForResponse(r => r.url().endsWith('/api/me/preferences') && r.request().method() === 'PUT' && r.ok());
        await choice.click();
        await saved;
    }
    await page.keyboard.press('Escape');
}

Given('Marie has chosen to send as soon as she stops dictating', async ({ chat }) => {
    const page = await chat.page('Marie');
    await chooseSendWhenStops(page, true);
    chat.atEnd(() => chooseSendWhenStops(page, false));
});

Given('Marie refuses the chat access to her microphone', async ({ chat }) => {
    await setUp(chat, { microphone: 'refused' });
});

Given("the French speech recognition is not yet on Marie's computer", async ({ chat }) => {
    await setUp(chat, { installed: ['en-US'], downloadable: ['fr-FR'] });
});

Given("Marie's browser cannot recognise speech", async ({ chat }) => {
    await setUp(chat, { recognition: 'none' });
});

Given("Marie's browser can recognise speech only by sending her voice to an outside service", async ({ chat }) => {
    await setUp(chat, { recognition: 'outside-service' });
});

Given("Marie's browser is in a language it cannot recognise on her computer", async ({ chat }) => {
    await setUp(chat, { language: 'eu-ES' });
});

Given('Marie has typed {string} in the message box', async ({ chat }, text: string) => {
    await messageBox(await chat.page('Marie')).fill(text);
});

Given('Marie has dictated {string}', async ({ chat }, text: string) => {
    await dictate(chat, text);
});

Given('Marie has turned on the microphone', async ({ chat }) => {
    await turnOnMicrophone(chat);
});

When('Marie turns on the microphone', async ({ chat }) => {
    await clickMicrophone(chat);
});

When('Marie turns on the microphone and says {string}', async ({ chat }, text: string) => {
    await speak(await turnOnMicrophone(chat), text);
});

When('Marie turns on the microphone and starts saying {string}', async ({ chat }, text: string) => {
    const page = await turnOnMicrophone(chat);
    await say(page, text.split(' ').slice(0, 3).join(' '), false);
});

When('Marie turns on the microphone and says nothing', async ({ chat }) => {
    await turnOnMicrophone(chat);
});

When('Marie turns off the microphone', async ({ chat }) => {
    await turnOffMicrophone(await chat.page('Marie'));
});

When('Marie corrects it to {string} and sends it', async ({ chat }, text: string) => {
    await sendText(await chat.page('Marie'), text);
});

When('Marie comes back to the chat in a later session', async ({ chat }) => {
    const page = await chat.page('Marie');
    await signOut(page);
    await signIn(page, 'marie');
});

When('Marie opens a conversation with the {string} agent', async ({ chat }, title: string) => {
    await ensureAgent(await chat.page('Marie'), chat.agentId(title));
});

When('Marie downloads the French speech recognition to her computer', async ({ chat }) => {
    const page = await chat.page('Marie');
    await microphone(page).click();
    await page.getByTestId('dictation-download-start').click();
    await expect(page.getByTestId('dictation-download')).toHaveCount(0);
    expect((await speechRecord(page)).installed).toEqual([{ langs: ['fr-FR'], processLocally: true }]);
});

Then('the message box holds {string}', async ({ chat }, text: string) => {
    await expect(messageBox(await chat.page('Marie'))).toHaveValue(text);
});

Then('she sees the first words in the message box while she is still speaking', async ({ chat }) => {
    const page = await chat.page('Marie');
    await expect(messageBox(page)).toHaveValue('How many days');
    await expect(listeningNotice(page)).toBeVisible();
    expect((await speechRecord(page)).listenings.at(-1)?.on).toBe(true);
});

Then('she is told the chat cannot hear her microphone', async ({ chat }) => {
    await expect(problem(await chat.page('Marie'))).toHaveAttribute('data-problem', 'microphone');
});

Then('she is told no words were heard', async ({ chat }) => {
    await expect(problem(await chat.page('Marie'))).toHaveAttribute('data-problem', 'noWords');
});

Then('nothing is sent to the {string} agent', async ({ chat }, title: string) => {
    const page = await chat.page('Marie');
    // What would be sent leaves right after the stop: a moment is left for it.
    await page.waitForTimeout(1_000);
    expect((await chat.runsOf(title)).length).toBe(runsBefore.get(chat));
});

Then('the {string} agent receives {string}', async ({ chat }, title: string, text: string) => {
    await expect.poll(async () => (await chat.runsOf(title)).at(-1)?.messages.at(-1)?.content).toBe(text);
});

Then('the chat still sends as soon as she stops dictating', async ({ chat }) => {
    const page = await chat.page('Marie');
    await expect(await sendWhenStopsChoice(page)).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');
});

Then('she sees that the chat is listening', async ({ chat }) => {
    const page = await chat.page('Marie');
    await expect(listeningNotice(page)).toBeVisible();
    await expect(page.getByTestId('dictation-stop')).toBeVisible();
});

Then('the chat no longer listens to her microphone', async ({ chat }) => {
    const page = await chat.page('Marie');
    await expect(listeningNotice(page)).toHaveCount(0);
    await expect.poll(async () => (await speechRecord(page)).listenings.map(l => l.on)).toEqual([false]);
});

Then('she is asked to download the French speech recognition to her computer', async ({ chat }) => {
    const ask = (await chat.page('Marie')).getByTestId('dictation-download');
    await expect(ask).toBeVisible();
    await expect(ask).toHaveAttribute('data-lang', 'fr-FR');
    await expect(ask).toContainText('French');
});

Then('the chat does not listen to her microphone until it is downloaded', async ({ chat }) => {
    expect((await speechRecord(await chat.page('Marie'))).listenings).toEqual([]);
});

Then('she does not see the microphone', async ({ chat }) => {
    const page = await chat.page('Marie');
    await expect(messageBox(page)).toBeEnabled();
    await expect(microphone(page)).toHaveCount(0);
});
