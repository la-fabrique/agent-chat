// Links to the company's other apps, shown at the bottom of the chat's menu. The company writes them in a file and
// decides who sees each one through the person's groups at the authorization server.

/** `label.key` is translated by the web app; `fallback` is shown when the person's language has no translation. */
export type AppLinkLabel = { key: string; fallback?: string };

/** What the web app shows and opens. `icon` is a Lucide icon name. */
export type AppLink = { label: AppLinkLabel; url: string; icon?: string; newTab?: boolean };

/** Without `groups`, everyone sees the link. */
export type OfferedAppLink = AppLink & { groups?: string[] };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

const LINK_FIELDS = ['label', 'url', 'icon', 'newTab', 'groups'];
const LABEL_FIELDS = ['key', 'fallback'];
const unknownField = (value: object, known: string[]) => Object.keys(value).find(field => !known.includes(field));

/**
 * Links of the company's file; Error naming the faulty link otherwise. An empty `groups` list is refused: the link
 * would be shown to no one, which a company never means. So is an unknown field: a misspelled `groups` would show the
 * link to everyone.
 */
export function parseAppLinks(content: unknown): OfferedAppLink[] {
    if (!Array.isArray(content)) throw new Error('links to other apps: a list is expected');
    return content.map((entry, index) => {
        const label = isObject(entry) && isObject(entry.label) ? entry.label : undefined;
        const key = isText(label?.key) ? label.key : undefined;
        const fail = (reason: string) => new Error(`link to another app ${key ? `"${key}"` : `#${index + 1}`}: ${reason}`);
        if (!label || !key) throw fail('label.key is required');
        const unknown = unknownField(entry as object, LINK_FIELDS);
        if (unknown !== undefined) throw fail(`unknown field "${unknown}"`);
        const unknownInLabel = unknownField(label, LABEL_FIELDS);
        if (unknownInLabel !== undefined) throw fail(`unknown field "label.${unknownInLabel}"`);
        const { url, icon, newTab, groups } = entry as Record<string, unknown>;
        if (label.fallback !== undefined && !isText(label.fallback)) throw fail('label.fallback must be a text');
        // Only web addresses: a javascript: or data: address would run in the chat's page.
        if (!isText(url) || !/^https?:\/\//i.test(url) || !URL.canParse(url)) throw fail('url must be an http or https address');
        if (icon !== undefined && !isText(icon)) throw fail('icon must be a text');
        if (newTab !== undefined && typeof newTab !== 'boolean') throw fail('newTab must be true or false');
        if (groups !== undefined && (!Array.isArray(groups) || !groups.every(isText))) throw fail('groups must be a list of group names');
        if (groups?.length === 0) throw fail('groups is empty, the link would be shown to no one');
        return {
            label: { key, ...(label.fallback === undefined ? {} : { fallback: label.fallback as string }) },
            url,
            ...(icon === undefined ? {} : { icon }),
            ...(newTab === undefined ? {} : { newTab }),
            ...(groups === undefined ? {} : { groups })
        };
    });
}

/** Links the person sees, in the file's order, without the groups they are meant for. */
export function linksFor(links: OfferedAppLink[], personGroups: string[]): AppLink[] {
    return links.filter(link => !link.groups || link.groups.some(group => personGroups.includes(group))).map(({ groups: _, ...link }) => link);
}
