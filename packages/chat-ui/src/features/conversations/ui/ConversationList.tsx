// The person's most recent conversations, in the sidebar, each by its title and the name of its agent; a click reopens
// it, its menu (on hover) renames or archives it. "Show more", always present, opens the page of all conversations:
// it is the only way to the archived conversations.
import { cn } from 'cn';
import { ErrorAlert } from 'core-ui/Feedback';
import { buttonVariants } from 'core-ui/primitives/button';
import { SidebarGroup, SidebarGroupContent } from 'core-ui/primitives/sidebar';
import { ListIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink } from 'react-router';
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
    return (
        <li className="group/item relative">
            <NavLink
                to={`/conversations/${encodeURIComponent(conversation.id)}`}
                className={({ isActive }) =>
                    cn(
                        'flex min-w-0 flex-col rounded-md py-1.5 pr-9 pl-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                        isActive && 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                    )
                }
                data-testid="conversation-item"
                data-agent={conversation.agent}
                data-conversation-id={conversation.id}
                title={conversation.title}
            >
                <span className="truncate" data-testid="conversation-title">
                    {conversation.title}
                </span>
                <span className="truncate text-xs font-normal text-muted-foreground">{conversation.agentName}</span>
            </NavLink>
            <ConversationMenu
                label={t('conversationMenuOf', { title: conversation.title })}
                title={conversation.title}
                archived={conversation.archived}
                onRename={title => void apply(actions.rename(conversation.id, title))}
                onArchive={() => void apply(actions.setArchived(conversation.id, true))}
                onUnarchive={() => void apply(actions.setArchived(conversation.id, false))}
                // Visible on hover, on focus or with the menu open: the list stays readable, the keyboard reaches it.
                className="absolute top-1.5 right-1 opacity-0 group-focus-within/item:opacity-100 group-hover/item:opacity-100 aria-expanded:opacity-100"
            />
            {actions.error && <ErrorAlert className="mt-1">{actions.error}</ErrorAlert>}
        </li>
    );
}

export function ConversationList({ version, onChanged }: { version: number; onChanged: ConversationChange }) {
    const { t } = useTranslation();
    const state = useConversations(version);
    return (
        <section aria-label={t('conversations.title')} className="flex flex-col">
            {state.status === 'error' && <ErrorAlert className="mx-2">{state.message}</ErrorAlert>}
            {state.status === 'ready' && state.conversations.length === 0 && (
                <p className="px-4 py-2 text-sm text-muted-foreground" data-testid="no-conversation">
                    {t('conversations.none')}
                </p>
            )}
            {state.status === 'ready' && state.conversations.length > 0 && (
                <SidebarGroup className="py-1" data-testid="conversation-list">
                    <SidebarGroupContent>
                        <ul className="flex flex-col gap-0.5">
                            {state.conversations.map(conversation => (
                                <ConversationItem key={conversation.id} conversation={conversation} onChanged={onChanged} />
                            ))}
                        </ul>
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
