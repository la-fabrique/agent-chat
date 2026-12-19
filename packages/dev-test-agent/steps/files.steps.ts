// Phrases of the files Marie sends: attaching them, what the agent receives, opening them again. Through the API,
// attaching a file is sending it with the message: the composer's own checks are proved in the browser.
import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { filesOf, mentionedFilesOf, textOf } from './clients/agent-mock.ts';
import type { SentFile } from './clients/chat-api.ts';
import type { ScenarioWorld } from './world.ts';

const MB = 1024 * 1024;
const TYPES: Record<string, string> = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    txt: 'text/plain',
    md: 'text/markdown',
    csv: 'text/csv',
    json: 'application/json',
    exe: 'application/x-msdownload'
};
/** The first bytes of a file of each type, as a real one starts. */
const HEADS: Record<string, Buffer> = {
    pdf: Buffer.from('%PDF-1.7\n'),
    png: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    jpg: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    gif: Buffer.from('GIF89a'),
    webp: Buffer.from('RIFF\0\0\0\0WEBPVP8 '),
    exe: Buffer.from('MZ\x90\0')
};

/** A file of the type its name says, padded to `size` bytes; its content tells it from another file of the same type. */
function fileNamed(name: string, size = 0): SentFile {
    const extension = name.split('.').at(-1) ?? '';
    const body = Buffer.from(`content of ${name}\n`);
    const head = Buffer.concat([HEADS[extension] ?? Buffer.alloc(0), body]);
    return { name, mimeType: TYPES[extension] ?? 'application/octet-stream', data: Buffer.concat([head, Buffer.alloc(Math.max(0, size - head.length), 0x20)]) };
}

async function lastUserFiles(world: ScenarioWorld): Promise<string[]> {
    const messages = await (await world.chat('Marie')).messages(world.conversation);
    return (messages.findLast(m => m.role === 'user')?.files ?? []).map(f => f.name);
}

async function fileId(world: ScenarioWorld, name: string): Promise<string> {
    const messages = await (await world.chat('Marie')).messages(world.conversation);
    const file = messages.flatMap(m => m.files ?? []).find(f => f.name === name);
    assert.ok(file, `the conversation holds no file ${name}`);
    return file.id;
}

async function lastReceived(world: ScenarioWorld, title: string) {
    const messages = (await world.runsOf(title)).at(-1)?.messages ?? [];
    return messages.findLast(m => m.role === 'user');
}

When(
    'Marie attaches the file {quoted} and writes {quoted} to the {quoted} agent',
    async function (this: ScenarioWorld, name: string, text: string, title: string) {
        await this.writeWithFiles('Marie', title, text, [fileNamed(name)]);
    }
);

When(
    'Marie drops the files {quoted} and {quoted} and writes {quoted} to the {quoted} agent',
    async function (this: ScenarioWorld, first: string, second: string, text: string, title: string) {
        await this.writeWithFiles('Marie', title, text, [fileNamed(first), fileNamed(second)]);
    }
);

When(
    'Marie attaches the files {quoted} and {quoted} and writes {quoted} to the {quoted} agent',
    async function (this: ScenarioWorld, first: string, second: string, text: string, title: string) {
        await this.writeWithFiles('Marie', title, text, [fileNamed(first), fileNamed(second)]);
    }
);

When('Marie attaches the file {quoted} and writes nothing to the {quoted} agent', async function (this: ScenarioWorld, name: string, title: string) {
    await this.writeWithFiles('Marie', title, '', [fileNamed(name)]);
});

Given('Marie has attached the files {quoted} and {quoted}', function (this: ScenarioWorld, first: string, second: string) {
    this.attached = [fileNamed(first), fileNamed(second)];
});

When(
    'she removes the file {quoted} and writes {quoted} to the {quoted} agent',
    async function (this: ScenarioWorld, name: string, text: string, title: string) {
        await this.writeWithFiles(
            'Marie',
            title,
            text,
            this.attached.filter(file => file.name !== name)
        );
    }
);

Then('she sees the file {quoted} under her message', async function (this: ScenarioWorld, name: string) {
    assert.ok((await lastUserFiles(this)).includes(name));
});

Then('she sees the files {quoted} and {quoted} under her message', async function (this: ScenarioWorld, first: string, second: string) {
    assert.deepEqual(await lastUserFiles(this), [first, second]);
});

Then('she does not see the file {quoted}', async function (this: ScenarioWorld, name: string) {
    assert.ok(!(await lastUserFiles(this)).includes(name));
});

When('Marie is about to attach a file', function (this: ScenarioWorld) {
    this.attached = [];
});

Then('she sees that she can attach up to 5 files, 20 MB in all, as PDF, image, text, CSV or JSON', async function (this: ScenarioWorld) {
    const batches = [
        [fileNamed('certificate.pdf', 19 * MB), fileNamed('scan.png'), fileNamed('photo.jpg'), fileNamed('notes.md'), fileNamed('days.csv')],
        [fileNamed('team.gif'), fileNamed('badge.webp'), fileNamed('notes.txt'), fileNamed('leave.json')]
    ];
    for (const files of batches) {
        const reply = await this.writeWithFiles('Marie', 'Leave', 'Please record this', files);
        assert.equal(reply.error, undefined, `refused: ${files.map(f => f.name).join(', ')}`);
    }
});

When('Marie attaches the file {quoted}', async function (this: ScenarioWorld, name: string) {
    await this.writeWithFiles('Marie', 'Leave', '', [fileNamed(name)]);
});

When(
    'Marie attaches a text file named {quoted} and writes {quoted} to the {quoted} agent',
    async function (this: ScenarioWorld, name: string, text: string, title: string) {
        await this.writeWithFiles('Marie', title, text, [{ ...fileNamed('notes.txt'), name, mimeType: fileNamed(name).mimeType }]);
    }
);

When(
    'Marie attaches files of {int} MB in all and writes {quoted} to the {quoted} agent',
    async function (this: ScenarioWorld, size: number, text: string, title: string) {
        await this.writeWithFiles('Marie', title, text, [fileNamed('a.pdf', (size / 2) * MB), fileNamed('b.pdf', (size / 2) * MB)]);
    }
);

When('Marie attaches {int} files and writes {quoted} to the {quoted} agent', async function (this: ScenarioWorld, count: number, text: string, title: string) {
    await this.writeWithFiles(
        'Marie',
        title,
        text,
        Array.from({ length: count }, (_, i) => fileNamed(`scan-${i + 1}.png`))
    );
});

Then('she is told the file {quoted} is not of a type the chat accepts', function (this: ScenarioWorld, _name: string) {
    assert.equal(this.reply?.error, 'file_type_refused');
});

// The agent joined the conversation before the message was refused: the conversation is kept, without the file.
Then('the file {quoted} is not attached', async function (this: ScenarioWorld, name: string) {
    const messages = await (await this.chat('Marie')).messages(this.conversation);
    assert.ok(!messages.some(m => m.files?.some(f => f.name === name)));
});

Then('she is told the files are too large', function (this: ScenarioWorld) {
    assert.equal(this.reply?.error, 'files_too_large');
});

Then('she is told she can attach up to {int} files', function (this: ScenarioWorld, _count: number) {
    assert.equal(this.reply?.error, 'too_many_files');
});

Then(
    'the {quoted} agent receives {quoted} with the file {quoted} as she sent it',
    async function (this: ScenarioWorld, title: string, text: string, name: string) {
        const received = await lastReceived(this, title);
        assert.equal(textOf(received), text);
        assert.deepEqual(filesOf(received), [{ name, data: fileNamed(name).data }]);
    }
);

Then(
    'the {quoted} agent receives the files {quoted} and {quoted} in that order',
    async function (this: ScenarioWorld, title: string, first: string, second: string) {
        assert.deepEqual(
            filesOf(await lastReceived(this, title)).map(f => f.name),
            [first, second]
        );
    }
);

Given('Marie has sent the file {quoted} to the {quoted} agent', async function (this: ScenarioWorld, name: string, title: string) {
    const reply = await this.writeWithFiles('Marie', title, 'Please record this', [fileNamed(name)]);
    assert.equal(reply.error, undefined);
});

Then('it is told the file {quoted} was attached to the earlier message, without its content', async function (this: ScenarioWorld, name: string) {
    const messages = (await this.runsOf(this.agentOfConversation(this.conversation))).at(-1)?.messages ?? [];
    const earlier = messages.filter(m => m.role === 'user').at(-2);
    assert.deepEqual(mentionedFilesOf(earlier), [name]);
    assert.deepEqual(filesOf(earlier), []);
});

Then('the {quoted} agent receives the file {quoted} as she sent it', async function (this: ScenarioWorld, title: string, name: string) {
    assert.deepEqual(filesOf(await lastReceived(this, title)), [{ name, data: fileNamed(name).data }]);
});

When('she opens the file {quoted} of the conversation', async function (this: ScenarioWorld, name: string) {
    this.openedFile = await (await this.chat('Marie')).file(this.conversation, await fileId(this, name));
});

Then('she gets the file {quoted} as she sent it', function (this: ScenarioWorld, name: string) {
    assert.deepEqual(this.openedFile, fileNamed(name).data);
});

When('Jean tries to open the file {quoted} of that conversation', async function (this: ScenarioWorld, name: string) {
    const id = await fileId(this, name);
    await this.attempt(async () => (await this.chat('Jean')).file(this.conversation, id));
});

Then('the file is unknown to Jean', function (this: ScenarioWorld) {
    assert.equal(this.refusal, 'unknown_conversation');
});
