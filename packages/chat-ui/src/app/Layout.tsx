import { AppShell } from 'core-ui/AppShell';
import { MessagesSquareIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { logout } from '../shared/model/auth.ts';
import { useMe } from '../shared/model/session.tsx';

/**
 * Shell of the chat: the sidebar carries, below the logo, what the screen gives (new conversation, list); the header,
 * the title of the conversation and its actions. The conversation takes the whole height below the header: it scrolls
 * its thread itself, the composer staying at the bottom.
 */
export function Layout({ title, headerEnd, sidebar, children }: { title: string; headerEnd?: ReactNode; sidebar?: ReactNode; children: ReactNode }) {
    const { t } = useTranslation();
    const me = useMe();
    return (
        <AppShell
            title={t('appTitle')}
            logo={<MessagesSquareIcon />}
            home={<Link to="/" />}
            nav={[]}
            sidebar={sidebar}
            crumbs={[{ label: title }]}
            headerEnd={headerEnd}
            user={{ name: me.name ?? me.username, detail: me.username }}
            onLogout={() => void logout()}
            texts={t('shell', { returnObjects: true })}
            // Window height minus the header (3rem) and, on a large screen, the shell's margins (1rem).
            contentClassName="h-[calc(100svh-3rem)] gap-0 overflow-hidden p-0 md:h-[calc(100svh-4rem)] lg:p-0"
        >
            {children}
        </AppShell>
    );
}
