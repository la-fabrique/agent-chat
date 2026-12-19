// The person's most recent conversations, in the sidebar, each by its title and the names of its agents, or those that
// mention what the person types in the search box above them; a click reopens it, its menu (on hover) renames or
// archives it. "Show more", always present, opens the page of all conversations:
// it is the only way to the archived conversations.
import { ErrorAlert } from 'core-ui/Feedback';
import { buttonVariants } from 'core-ui/primitives/button';
import { SidebarGroup, SidebarGroupContent, SidebarInput } from 'core-ui/primitives/sidebar';
import { SidebarMenu, SidebarMenuAction, SidebarMenuButton, SidebarMenuItem } from 'core-ui/primitives/sidebar-menu';
import { ListIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, useMatch } from 'react-router';
import type { ConversationSummary } from '../../../shared/api/types.ts';
import { useConversationActions } from '../../../shared/model/useConversationActions.ts';
import { ConversationMenu } from '../../../shared/ui/ConversationMenu.tsx';
import { useConversations } from '../model/useConversations.ts';

/** Conversation changed from the list: the page showing it follows its title, or leaves it if it is archived. */
export type ConversationChange = (conversation: ConversationSummary) => void;

function ConversationItem({ conversation, onChanged }: { conversation: ConversationSummary; onChanged: ConversationChange }) {
    const { t } = useTranslation();
    const actions = useConversationActions();
    const apply = async (done: Promise<ConversationSummary | undefined>) => {
        const updated = await done;
        if (updated) onChanged(updated);
    };
    const path = `/conversations/${encodeURIComponent(conversation.id)}`;
    const isActive = useMatch(path) !== null;
    return (
        <SidebarMenuItem>
            <SidebarMenuButton
                render={<NavLink to={path} />}
                isActive={isActive}
                size="lg"
                data-testid="conversation-item"
                data-agent={conversation.agents.map(a => a.agent).join(' ')}
                data-conversation-id={conversation.id}
                title={conversation.title}
            >
                <div className="flex min-w-0 flex-col">
                    <span className="truncate" data-testid="conversation-title">
                        {conversation.title}
                    </span>
                    <span className="truncate text-xs font-normal text-muted-foreground">{conversation.agents.map(a => a.name).join(', ')}</span>
                </div>
            </SidebarMenuButton>
            <ConversationMenu
                label={t('conversationMenuOf', { title: conversation.title })}
                title={conversation.title}
                archived={conversation.archived}
                onRename={title => void apply(actions.rename(conversation.id, title))}
                onArchive={() => void apply(actions.setArchived(conversation.id, true))}
                onUnarchive={() => void apply(actions.setArchived(conversation.id, false))}
                trigger={<SidebarMenuAction showOnHover />}
            />
            {actions.error && <ErrorAlert className="mt-1">{actions.error}</ErrorAlert>}
        </SidebarMenuItem>
    );
}

export function ConversationList({ version, onChanged }: { version: number; onChanged: ConversationChange }) {
    const { t } = useTranslation();
    const [search, setSearch] = useState('');
    const state = useConversations(version, search);
    return (
        <section aria-label={t('conversations.title')} className="flex flex-col">
            <div className="px-2 pb-1">
                <SidebarInput
                    type="search"
                    aria-label={t('conversations.search')}
                    placeholder={t('conversations.search')}
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                />
            </div>
            {state.status === 'error' && <ErrorAlert className="mx-2">{state.message}</ErrorAlert>}
            {state.status === 'ready' && state.conversations.length === 0 && (
                <p className="px-4 py-2 text-sm text-muted-foreground" data-testid="no-conversation">
                    {state.search ? t('conversations.noneFound', { search: state.search }) : t('conversations.none')}
                </p>
            )}
            {state.status === 'ready' && state.conversations.length > 0 && (
                <SidebarGroup className="py-1" data-testid="conversation-list">
                    <SidebarGroupContent>
                        <SidebarMenu>
                            {state.conversations.map(conversation => (
                                <ConversationItem key={conversation.id} conversation={conversation} onChanged={onChanged} />
                            ))}
                        </SidebarMenu>
                    </SidebarGroupContent>
                </SidebarGroup>
            )}
            <Link to="/conversations" className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'mx-2 mt-1 self-start text-muted-foreground' })}>
                <ListIcon />
                {t('conversations.showMore')}
            </Link>
        </section>
    );
}
