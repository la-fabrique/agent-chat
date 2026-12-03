// Header of the shown conversation, on the right of the top bar: a discreet reminder of its agent, and the menu of the
// conversation (rename it, archive it, or unarchive it if it is archived).
import { BotIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ConversationMenu } from '../../../shared/ui/ConversationMenu.tsx';

export type ConversationAgent = { agent: string; name: string };

export function ConversationHeader(props: {
    agent?: ConversationAgent;
    title: string;
    archived: boolean;
    /** False while the conversation does not exist on the API side (before the first message) or is loading. */
    canEdit: boolean;
    onRename: (title: string) => void;
    onArchive: () => void;
    onUnarchive: () => void;
}) {
    const { t } = useTranslation();
    const { agent, title, archived, canEdit, onRename, onArchive, onUnarchive } = props;
    return (
        <>
            {agent && (
                <span className="flex items-center gap-1.5 text-sm text-muted-foreground" data-testid="conversation-agent" data-agent={agent.agent}>
                    <BotIcon className="size-4" aria-hidden />
                    {agent.name}
                    {archived && <span className="text-xs">{t('chat.archived')}</span>}
                </span>
            )}
            {canEdit && (
                <ConversationMenu
                    label={t('conversationMenu')}
                    title={title}
                    archived={archived}
                    onRename={onRename}
                    onArchive={onArchive}
                    onUnarchive={onUnarchive}
                />
            )}
        </>
    );
}
