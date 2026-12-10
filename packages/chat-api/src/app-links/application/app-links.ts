// Use case of the links to other apps: each person reads those meant for them.
import { type AppLink, linksFor, type OfferedAppLink } from '../domain/app-link.ts';

type CallerLike = { groups: string[] };

export type AppLinks = ReturnType<typeof createAppLinks>;

export function createAppLinks(deps: { links: OfferedAppLink[] }) {
    const { links } = deps;
    return { of: (caller: CallerLike): AppLink[] => linksFor(links, caller.groups) };
}
