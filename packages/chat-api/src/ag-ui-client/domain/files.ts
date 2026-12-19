// Files of a message as AG-UI 1.0 carries them: media parts whose `data` source holds the bytes in base64. The file's
// name travels in the part's `metadata`, the protocol's free field: no standard field of the part names a file.

/** A file as the web app sends it, its bytes still in base64. */
export type SentFile = { name: string; mimeType: string; base64: string };

/** A file the agent reads: its bytes, or only its name once the agent already answered the message it came with. */
export type AgentFile = { name: string; mimeType: string; base64?: string };

const MEDIA_PARTS = new Set(['image', 'audio', 'video', 'document']);

type Part = { type?: unknown; source?: { type?: unknown; value?: unknown; mimeType?: unknown }; metadata?: { name?: unknown } };

/**
 * Files of a message, in order. A part whose bytes are elsewhere (a URL, a provider's file) is undefined: the chat
 * keeps only what it can show the person again.
 */
export function sentFilesOf(content: unknown): SentFile[] | undefined {
    if (!Array.isArray(content)) return [];
    const files: SentFile[] = [];
    for (const part of content as Part[]) {
        if (typeof part !== 'object' || part === null || !MEDIA_PARTS.has(String(part.type))) continue;
        const { source, metadata } = part;
        if (source?.type !== 'data' || typeof source.value !== 'string' || typeof source.mimeType !== 'string') return undefined;
        const name = typeof metadata?.name === 'string' && metadata.name.trim() ? metadata.name.trim() : undefined;
        if (!name) return undefined;
        files.push({ name, mimeType: source.mimeType, base64: source.value });
    }
    return files;
}

/** A file named instead of sent. */
export const fileMention = (file: { name: string; mimeType: string }): string => `[Attached file: ${file.name} (${file.mimeType})]`;

/** The part the agent gets for a file: its bytes, or a line naming it. */
export function filePart(file: AgentFile): Record<string, unknown> {
    if (file.base64 === undefined) return { type: 'text', text: fileMention(file) };
    const type = file.mimeType.startsWith('image/') ? 'image' : 'document';
    return { type, source: { type: 'data', value: file.base64, mimeType: file.mimeType }, metadata: { name: file.name } };
}

/** Content of a message with files: its text first, if any, then each file in order. */
export function contentWithFiles(text: string, files: AgentFile[]): Record<string, unknown>[] {
    return [...(text ? [{ type: 'text', text }] : []), ...files.map(filePart)];
}
