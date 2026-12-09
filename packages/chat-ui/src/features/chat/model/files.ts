// Files Marie attaches to a message: the ones the chat accepts, checked before they leave so that she learns at once
// why one is refused; the chat API checks them again. assistant-ui keeps them in the composer until the message is sent.
import type { AttachmentAdapter, CompleteAttachment, PendingAttachment } from '@assistant-ui/react';
import type { OutgoingFile } from '../../../shared/api/types.ts';

export const MAX_FILES = 5;
export const MAX_TOTAL_BYTES = 20 * 1024 * 1024;

/** Accepted types, by extension: browsers often give no type for a Markdown or CSV file. */
const TYPES: Record<string, string> = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    txt: 'text/plain',
    md: 'text/markdown',
    csv: 'text/csv',
    json: 'application/json'
};

const ACCEPTED = new Set(Object.values(TYPES));

/** The type the chat names the file by; undefined when the chat does not accept it. */
export function acceptedType(file: { name: string; type: string }): string | undefined {
    const declared = file.type.split(';')[0]?.trim().toLowerCase() ?? '';
    if (ACCEPTED.has(declared)) return declared;
    return TYPES[file.name.split('.').at(-1)?.toLowerCase() ?? ''];
}

/** Why the files of a message cannot leave together; undefined when they can. */
export function refusalOf(files: readonly { size: number }[]): 'tooMany' | 'tooLarge' | undefined {
    if (files.length > MAX_FILES) return 'tooMany';
    if (files.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_BYTES) return 'tooLarge';
    return undefined;
}

function base64Of(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).slice(String(reader.result).indexOf(',') + 1));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}

/**
 * Accepts every file, then refuses itself the ones of another type: assistant-ui's own filter would refuse them without
 * telling which file it was. `onRefused` gets the name of a refused file, and undefined once a file is accepted.
 */
export function fileAdapter(onRefused: (name: string | undefined) => void): AttachmentAdapter {
    return {
        accept: '*',
        async add({ file }): Promise<PendingAttachment> {
            const mimeType = acceptedType(file);
            if (!mimeType) {
                onRefused(file.name);
                throw new Error(`${file.name} is not of an accepted type`);
            }
            onRefused(undefined);
            const type = mimeType.startsWith('image/') ? 'image' : 'document';
            return {
                id: crypto.randomUUID(),
                type,
                name: file.name,
                contentType: mimeType,
                file,
                status: { type: 'requires-action', reason: 'composer-send' }
            };
        },
        async send(attachment): Promise<CompleteAttachment> {
            const data = await base64Of(attachment.file);
            const part = { type: 'file' as const, filename: attachment.name, mimeType: attachment.contentType ?? '', data };
            return { ...attachment, status: { type: 'complete' }, content: [part] };
        },
        async remove() {}
    };
}

/** The files of a sent message, as the chat API takes them. */
export function outgoingFiles(attachments: readonly CompleteAttachment[]): OutgoingFile[] {
    return attachments.flatMap(attachment =>
        attachment.content.flatMap(part =>
            part.type === 'file'
                ? [{ name: part.filename ?? attachment.name, mimeType: part.mimeType, size: Math.floor((part.data.length * 3) / 4), base64: part.data }]
                : []
        )
    );
}
