/** The languages the chat speaks, read with the texts: adding one is dropping its files next to the others. */
export type Languages = { fallback: string; supported: string[] };

// Read before sign-in, without a token: the sign-in screen itself needs the texts.
export async function readLanguages(): Promise<Languages> {
    const response = await fetch('/locales/languages.json');
    if (!response.ok) throw new Error(`/locales/languages.json: HTTP ${response.status}`);
    return (await response.json()) as Languages;
}
