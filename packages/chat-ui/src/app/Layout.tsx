import { AppShell, type ShellNavItem } from 'core-ui/AppShell';
import { Notice } from 'core-ui/Feedback';
import { Button } from 'core-ui/primitives/button';
import { LinkIcon, MessagesSquareIcon } from 'lucide-react';
import { DynamicIcon, type IconName } from 'lucide-react/dynamic';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { AppLink } from '../shared/api/types.ts';
import { useAppLinks } from '../shared/model/app-links.ts';
import { login, logout } from '../shared/model/auth.ts';
import { useMe, useSessionEnded } from '../shared/model/session.tsx';

const genericIcon = () => <LinkIcon />;

/** The label in the chat's language, else the company's fallback, else the key: a missing text shows as such. */
function otherApp(link: AppLink, translate: (key: string, fallback: string) => string): ShellNavItem {
    // An unknown icon name shows the generic link icon.
    const icon = link.icon ? <DynamicIcon name={link.icon as IconName} fallback={genericIcon} /> : <LinkIcon />;
    const newTab = link.newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {};
    return { label: translate(link.label.key, link.label.fallback ?? link.label.key), icon, link: <a href={link.url} {...newTab} /> };
}

/** The person signs in again when they choose to: leaving the page loses the message they are writing. */
function SessionEndedNotice() {
    const { t } = useTranslation();
    if (!useSessionEnded()) return null;
    return (
        <div className="shrink-0 p-4">
            <Notice
                tone="warning"
                role="status"
                data-testid="session-ended"
                title={t('session.ended')}
                description={t('session.endedHint')}
                action={
                    <Button size="sm" type="button" onClick={() => void login()}>
                        {t('session.signInAgain')}
                    </Button>
                }
            />
        </div>
    );
}

/**
 * Shell of the chat: the sidebar carries, below the logo, what the screen gives (new conversation, list); the header,
 * the title of the conversation and its actions. The conversation takes the whole height below the header: it scrolls
 * its thread itself, the composer staying at the bottom. The links to the company's other apps meant for the person
 * sit at the bottom of the sidebar, above them.
 */
export function Layout({ title, headerEnd, sidebar, children }: { title: string; headerEnd?: ReactNode; sidebar?: ReactNode; children: ReactNode }) {
    const { t } = useTranslation();
    const me = useMe();
    const appLinks = useAppLinks();
    // The keys come from the company's settings, not from the code: they escape the type check of the texts.
    const translate = (key: string, fallback: string) => t(key as never, { defaultValue: fallback }) as string;
    return (
        <AppShell
            title={t('appTitle')}
            logo={<MessagesSquareIcon />}
            home={<Link to="/" />}
            nav={[]}
            otherApps={appLinks.length ? appLinks.map(link => otherApp(link, translate)) : undefined}
            sidebar={sidebar}
            crumbs={[{ label: title }]}
            headerEnd={headerEnd}
            user={{ name: me.name ?? me.username, detail: me.username }}
            onLogout={() => void logout()}
            // Text by text: the company may replace one of them, and a whole group would come from its file alone.
            texts={{
                navigation: t('shell.navigation'),
                otherApps: t('shell.otherApps'),
                logout: t('shell.logout'),
                breadcrumb: t('shell.breadcrumb'),
                toggleMenu: t('shell.toggleMenu'),
                menuTitle: t('shell.menuTitle'),
                menuDescription: t('shell.menuDescription'),
                theme: {
                    toggle: t('shell.theme.toggle'),
                    light: t('shell.theme.light'),
                    dark: t('shell.theme.dark'),
                    system: t('shell.theme.system')
                }
            }}
            // Window height minus the header (3rem) and, on a large screen, the shell's margins (1rem). Without flex-none,
            // the shell's flex-1 would let the content grow with the conversation, and the whole page scroll instead.
            contentClassName="h-[calc(100svh-3rem)] flex-none gap-0 overflow-hidden p-0 md:h-[calc(100svh-4rem)] lg:p-0"
        >
            <SessionEndedNotice />
            {children}
        </AppShell>
    );
}
