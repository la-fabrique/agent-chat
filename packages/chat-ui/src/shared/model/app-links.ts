// Links to the company's other apps meant for the signed-in person, read once per visit: every screen shows them.
import { useEffect, useState } from 'react';
import { api } from '../api/client.ts';
import type { AppLink } from '../api/types.ts';

let read: Promise<AppLink[]> | undefined;
// Once read, a screen that mounts shows the links at once instead of blinking them out and back.
let readLinks: AppLink[] | undefined;

/** Empty until read; a failure shows no link rather than an error: the chat works without them. */
export function useAppLinks(): AppLink[] {
    const [links, setLinks] = useState<AppLink[]>(() => readLinks ?? []);
    useEffect(() => {
        let current = true;
        read ??= api
            .appLinks()
            .catch((): AppLink[] => [])
            .then(found => (readLinks = found));
        void read.then(found => current && setLinks(found));
        return () => {
            current = false;
        };
    }, []);
    return links;
}
