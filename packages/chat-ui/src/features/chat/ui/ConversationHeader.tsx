// Header of the shown conversation, on the right of the top bar: its agents, whether it is archived, and its menu (rename it,
// archive it, or unarchive it if it is archived).
import { useTranslation } from 'react-i18next';
import type { ConversationAgent } from '../../../shared/api/types.ts';
import { ConversationMenu } from '../../../shared/ui/ConversationMenu.tsx';
import { ConversationAgents } from './ConversationAgents.tsx';

export function ConversationHeader(props: {
    title: string;
    agents: ConversationAgent[];
    archived: boolean;
    /** False while the conversation does not exist on the API side (before the first message) or is loading. */
    canEdit: boolean;
    onRename: (title: string) => void;
    onArchive: () => void;
    onUnarchive: () => void;
}) {
    const { t } = useTranslation();
    const { title, agents, archived, canEdit, onRename, onArchive, onUnarchive } = props;
    return (
        <>
            <ConversationAgents agents={agents} />
            {archived && <span className="text-xs text-muted-foreground">{t('chat.archived')}</span>}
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
