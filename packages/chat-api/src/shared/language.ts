// The language of the texts the API writes for the person, chosen from the request's Accept-Language header.

export const LANGUAGES = ['en', 'fr'] as const;
export type Language = (typeof LANGUAGES)[number];

/** English when the header names no language the API speaks: a client that states no preference still gets one. */
const FALLBACK: Language = 'en';

const isLanguage = (tag: string): tag is Language => (LANGUAGES as readonly string[]).includes(tag);

/** "fr-BE;q=0.9, en;q=0.8": the spoken language with the highest weight; a weight of 0 means "not this one". */
export function languageOf(acceptLanguage: string | undefined): Language {
    const ranked = (acceptLanguage ?? '')
        .split(',')
        .map((part, index) => {
            const [range = '', ...params] = part.trim().split(';');
            const q = params.map(p => p.trim()).find(p => p.startsWith('q='));
            const weight = q === undefined ? 1 : Number(q.slice(2));
            return { language: range.trim().toLowerCase().split('-')[0] ?? '', weight: Number.isNaN(weight) ? 0 : weight, index };
        })
        .filter(r => r.weight > 0)
        .sort((a, b) => b.weight - a.weight || a.index - b.index);
    return ranked.map(r => r.language).find(isLanguage) ?? FALLBACK;
}
