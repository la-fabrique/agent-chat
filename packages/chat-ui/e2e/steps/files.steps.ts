// Chat browser steps: Marie attaches files with the button or by dropping them, sees what the chat accepts and why a
// file is refused, finds the files under her message and opens them again.
import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { ensureAgent, userMessages, waitForResponseEnd } from '../chat-page.ts';
import { type ChatWorld, Given, Then, When } from './fixtures.ts';
import { writeTo } from './write.steps.ts';

type TestFile = { name: string; mimeType: string; buffer: Buffer };

const HEADS: Record<string, { mimeType: string; head: Buffer }> = {
    pdf: { mimeType: 'application/pdf', head: Buffer.from('%PDF-1.7\n') },
    png: { mimeType: 'image/png', head: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
    exe: { mimeType: 'application/x-msdownload', head: Buffer.from('MZ\x90\0') }
};

/** A file of the type its name says; its content tells it from another file of the same type. */
function fileNamed(name: string): TestFile {
    const { mimeType, head } = HEADS[name.split('.').at(-1) ?? ''] ?? { mimeType: 'application/octet-stream', head: Buffer.alloc(0) };
    return { name, mimeType, buffer: Buffer.concat([head, Buffer.from(`content of ${name}\n`)]) };
}

const composerFiles = (page: Page) => page.getByTestId('composer-files').locator('[data-slot="file-chip-name"]');
const lastUserFiles = (page: Page) => userMessages(page).last().locator('[data-slot="file-chip-name"]');

/** The conversation shown talks with the scenario's agent, the one named or else the only one declared. */
async function withAgent(chat: ChatWorld, title?: string): Promise<Page> {
    const page = await chat.page('Marie');
    await ensureAgent(page, chat.agentId(title ?? [...chat.agents.keys()][0] ?? ''));
    return page;
}

/** Attaches the files with the composer's button, through the browser's file picker. */
async function attach(page: Page, files: TestFile[]): Promise<void> {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Attach files' }).click();
    await (await chooser).setFiles(files);
}

/** Drops the files on the conversation, as from the desktop. */
async function drop(page: Page, files: TestFile[]): Promise<void> {
    const sent = files.map(({ name, mimeType, buffer }) => ({ name, mimeType, base64: buffer.toString('base64') }));
    const transfer = await page.evaluateHandle(dropped => {
        const data = new DataTransfer();
        for (const { name, mimeType, base64 } of dropped)
            data.items.add(new File([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], name, { type: mimeType }));
        return data;
    }, sent);
    const zone = page.getByTestId('dropzone');
    await zone.dispatchEvent('dragenter', { dataTransfer: transfer });
    await zone.dispatchEvent('drop', { dataTransfer: transfer });
}

async function sendFiles(chat: ChatWorld, title: string, text: string, files: TestFile[]): Promise<Page> {
    const page = await withAgent(chat, title);
    await attach(page, files);
    await expect(composerFiles(page)).toHaveText(files.map(f => f.name));
    return writeTo(chat, title, text);
}

When('Marie attaches the file {string} and writes {string} to the {string} agent', async ({ chat }, name: string, text: string, title: string) => {
    await sendFiles(chat, title, text, [fileNamed(name)]);
});

When(
    'Marie drops the files {string} and {string} and writes {string} to the {string} agent',
    async ({ chat }, first: string, second: string, text: string, title: string) => {
        const page = await withAgent(chat, title);
        await drop(page, [fileNamed(first), fileNamed(second)]);
        await expect(composerFiles(page)).toHaveText([first, second]);
        await writeTo(chat, title, text);
    }
);

Given('Marie has attached the files {string} and {string}', async ({ chat }, first: string, second: string) => {
    const page = await withAgent(chat);
    await attach(page, [fileNamed(first), fileNamed(second)]);
    await expect(composerFiles(page)).toHaveText([first, second]);
});

When('she removes the file {string} and writes {string} to the {string} agent', async ({ chat }, name: string, text: string, title: string) => {
    const page = await chat.page('Marie');
    await page.getByRole('button', { name: `Remove ${name}` }).click();
    await expect(composerFiles(page)).not.toContainText([name]);
    await writeTo(chat, title, text);
});

Then('she sees the file {string} under her message', async ({ chat }, name: string) => {
    await expect(lastUserFiles(await chat.page('Marie'))).toContainText([name]);
});

Then('she sees the files {string} and {string} under her message', async ({ chat }, first: string, second: string) => {
    await expect(lastUserFiles(await chat.page('Marie'))).toHaveText([first, second]);
});

Then('she does not see the file {string}', async ({ chat }, name: string) => {
    const page = await chat.page('Marie');
    await waitForResponseEnd(page);
    await expect(lastUserFiles(page)).not.toContainText([name]);
});

When('Marie is about to attach a file', async ({ chat }) => {
    const page = await withAgent(chat);
    await page.getByRole('button', { name: 'Attach files' }).hover();
});

Then('she sees that she can attach up to 5 files, 20 MB in all, as PDF, image, text, CSV or JSON', async ({ chat }) => {
    await expect((await chat.page('Marie')).getByTestId('accepted-files')).toHaveText('Up to 5 files, 20 MB in all: PDF, image, text, CSV or JSON');
});

When('Marie attaches the file {string}', async ({ chat }, name: string) => {
    await attach(await withAgent(chat), [fileNamed(name)]);
});

Then('she is told the file {string} is not of a type the chat accepts', async ({ chat }, name: string) => {
    await expect((await chat.page('Marie')).getByTestId('file-refusal')).toHaveText(`${name} is not of a type the chat accepts`);
});

Then('the file {string} is not attached', async ({ chat }, name: string) => {
    await expect(composerFiles(await chat.page('Marie'))).not.toContainText([name]);
});

Given('Marie has sent the file {string} to the {string} agent', async ({ chat }, name: string, title: string) => {
    const page = await sendFiles(chat, title, 'Please record this', [fileNamed(name)]);
    await waitForResponseEnd(page);
});

When('she opens the file {string} of the conversation', async ({ chat }, name: string) => {
    const page = await chat.page('Marie');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: `Open ${name}` }).click();
    chat.downloaded = await readFile(await (await download).path());
});

Then('she gets the file {string} as she sent it', ({ chat }, name: string) => {
    expect(chat.downloaded?.equals(fileNamed(name).buffer)).toBe(true);
});
