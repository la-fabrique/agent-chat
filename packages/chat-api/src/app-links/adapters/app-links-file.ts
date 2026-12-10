// The company's file of links to other apps, read once when the chat API starts: a change needs a restart.
import { readFile } from 'node:fs/promises';
import { type OfferedAppLink, parseAppLinks } from '../domain/app-link.ts';

/** No link without a file; Error when the file cannot be read or holds a faulty link, so that the start stops. */
export async function readAppLinksFile(path: string | undefined): Promise<OfferedAppLink[]> {
    if (!path) return [];
    const text = await readFile(path, 'utf8');
    try {
        return parseAppLinks(JSON.parse(text));
    } catch (error) {
        throw new Error(`${path}: ${error instanceof Error ? error.message : String(error)}`);
    }
}
