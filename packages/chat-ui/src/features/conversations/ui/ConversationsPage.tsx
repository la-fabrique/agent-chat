// Page of all conversations, opened by "Show more": the "New conversation" button, then two tabs, "Active" and
// "Archived" (kept in the address to survive a reload), each a table whose rows arrive in batches when its bottom
// becomes visible.
import { ErrorAlert } from 'core-ui/Feedback';
import { Tabs, TabsList, TabsTrigger } from 'core-ui/primitives/tabs';
import { type ComponentType, type ReactNode, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import type { ConversationSummary } from '../../../shared/api/types.ts';
import { useConversationActions } from '../../../shared/model/useConversationActions.ts';
import { NewConversationButton } from '../../../shared/ui/NewConversationButton.tsx';
import { useConversationPages } from '../model/useConversationPages.ts';
import { useWhenVisible } from '../model/useWhenVisible.ts';
import { ConversationTable, type RowGestures } from './ConversationTable.tsx';

type PageShell = ComponentType<{ title: string; sidebar: ReactNode; children: ReactNode }>;

function TabRows({ archived, changed, onChanged }: { archived: boolean; changed?: ConversationSummary; onChanged: (c: ConversationSummary) => void }) {
    const { t } = useTranslation();
    const pages = useConversationPages(archived);
    const actions = useConversationActions();
    const bottom = useWhenVisible<HTMLDivElement>(pages.loadMore, pages.loading);
    const { apply } = pages;

    // Conversation changed from the sidebar: the row follows, or leaves the tab.
    useEffect(() => {
        if (changed) apply(changed);
    }, [changed, apply]);

    const done = (updated: ConversationSummary | undefined) => {
        if (!updated) return;
        apply(updated);
        onChanged(updated);
    };
    const gestures: RowGestures = {
        onRename: (c, title) => void actions.rename(c.id, title).then(done),
        onSetArchived: (c, value) => void actions.setArchived(c.id, value).then(done)
    };
    const label = archived ? t('conversations.archived') : t('conversations.active');

    return (
        <section aria-label={label} className="flex flex-col gap-2">
            {actions.error && <ErrorAlert>{actions.error}</ErrorAlert>}
            {pages.rows.length > 0 && <ConversationTable rows={pages.rows} gestures={gestures} />}
            {pages.error && <ErrorAlert>{pages.error}</ErrorAlert>}
            {pages.loading && (
                <p className="py-2 text-center text-sm text-muted-foreground" data-testid="conversations-loading">
                    {t('conversations.loading')}
                </p>
            )}
            {pages.complete && pages.rows.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground" data-testid="no-conversation">
                    {archived ? t('conversations.noneArchived') : t('conversations.none')}
                </p>
            )}
            {pages.complete && pages.rows.length > 0 && (
                <p className="py-2 text-center text-xs text-muted-foreground" data-testid="conversations-end">
                    {t('conversations.end')}
                </p>
            )}
            <div ref={bottom} aria-hidden className="h-px" />
        </section>
    );
}

export function ConversationsPage(props: {
    shell: PageShell;
    sidebar: ReactNode;
    /** Last conversation changed from the sidebar. */
    changed?: ConversationSummary;
    onChanged: (conversation: ConversationSummary) => void;
}) {
    const { shell: Shell, sidebar, changed, onChanged } = props;
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [search, setSearch] = useSearchParams();
    const archived = search.get('archived') === 'true';
    const showTab = (value: unknown) => setSearch(value === 'archived' ? { archived: 'true' } : {});

    return (
        <Shell title={t('conversations.title')} sidebar={sidebar}>
            <div className="h-full overflow-y-auto">
                <div className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-6">
                    <div className="flex items-center justify-between gap-4">
                        <h1 className="text-2xl font-semibold">{t('conversations.title')}</h1>
                        <NewConversationButton onClick={() => navigate('/')} />
                    </div>
                    <Tabs value={archived ? 'archived' : 'active'} onValueChange={showTab}>
                        <TabsList>
                            <TabsTrigger value="active">{t('conversations.activeTab')}</TabsTrigger>
                            <TabsTrigger value="archived">{t('conversations.archivedTab')}</TabsTrigger>
                        </TabsList>
                    </Tabs>
                    {/* One key per tab: switching tabs starts again from an empty list. */}
                    <TabRows key={String(archived)} archived={archived} changed={changed} onChanged={onChanged} />
                </div>
            </div>
        </Shell>
    );
}
