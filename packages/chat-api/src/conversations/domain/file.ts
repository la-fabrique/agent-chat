// Files the person attaches to a message: what the chat accepts, and the file as it keeps it. The chat checks the
// bytes, not only the type the browser declares: a renamed file would reach the agent as what it is not.
import { Buffer } from 'node:buffer';
import { ChatError } from '../../shared/errors.ts';

/** A file of a message as the person sees it. */
export type AttachedFile = { id: string; name: string; mimeType: string; size: number };

/** A file with its bytes, which the agent reads only in the run that answers its message. */
export type FileContent = AttachedFile & { data: Buffer };

export const MAX_FILES = 5;
export const MAX_TOTAL_BYTES = 20 * 1024 * 1024;

const startsWith = (data: Buffer, ...bytes: number[]) => bytes.every((byte, i) => data[i] === byte);
const ascii = (data: Buffer, at: number, text: string) => data.subarray(at, at + text.length).toString('latin1') === text;

/** Text is read as UTF-8 by the model: bytes that are not, or binary bytes, are another kind of file. */
function isText(data: Buffer): boolean {
    if (data.includes(0)) return false;
    try {
        new TextDecoder('utf-8', { fatal: true }).decode(data);
        return true;
    } catch {
        return false;
    }
}

const SIGNATURES: Record<string, (data: Buffer) => boolean> = {
    'application/pdf': data => ascii(data, 0, '%PDF-'),
    'image/png': data => startsWith(data, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    'image/jpeg': data => startsWith(data, 0xff, 0xd8, 0xff),
    'image/gif': data => ascii(data, 0, 'GIF87a') || ascii(data, 0, 'GIF89a'),
    'image/webp': data => ascii(data, 0, 'RIFF') && ascii(data, 8, 'WEBP'),
    'text/plain': isText,
    'text/markdown': isText,
    'text/csv': isText,
    'application/json': isText
};

/** The type without its parameters (`text/plain; charset=utf-8`), as the chat names it. */
const baseType = (mimeType: string) => mimeType.split(';')[0]?.trim().toLowerCase() ?? '';

/**
 * The files of a new message, checked as a whole: too many or too heavy together, or one whose bytes are not of an
 * accepted type, and the message is refused before the agent gets anything.
 */
export function acceptedFiles(sent: { name: string; mimeType: string; base64: string }[], nextId: () => string): FileContent[] {
    if (sent.length > MAX_FILES) throw new ChatError('too_many_files');
    const files = sent.map(({ name, mimeType, base64 }) => ({ name, mimeType: baseType(mimeType), data: Buffer.from(base64, 'base64') }));
    if (files.reduce((total, file) => total + file.data.length, 0) > MAX_TOTAL_BYTES) throw new ChatError('files_too_large');
    return files.map(({ name, mimeType, data }) => {
        if (!SIGNATURES[mimeType]?.(data)) throw new ChatError('file_type_refused');
        return { id: nextId(), name, mimeType, size: data.length, data };
    });
}

/** The file as the person sees it, without its bytes. */
export const attachedFile = ({ id, name, mimeType, size }: AttachedFile): AttachedFile => ({ id, name, mimeType, size });
