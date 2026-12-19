// Table of a tab of the conversations page: title, agent, date of the last message and menu of the row. A click on the
// row reopens the conversation; the menu renames, archives or unarchives it.
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from 'core-ui/primitives/table';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import type { ConversationSummary } from '../../../shared/api/types.ts';
import { lastMessageLabel } from '../../../shared/model/last-message-date.ts';
import { ConversationMenu } from '../../../shared/ui/ConversationMenu.tsx';

export type RowGestures = {
    onRename: (conversation: ConversationSummary, title: string) => void;
    onSetArchived: (conversation: ConversationSummary, archived: boolean) => void;
};

const pathOf = (conversation: ConversationSummary) => `/conversations/${encodeURIComponent(conversation.id)}`;

function ConversationRow({ conversation, now, gestures }: { conversation: ConversationSummary; now: Date; gestures: RowGestures }) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    return (
        <TableRow
            className="cursor-pointer"
            onClick={() => navigate(pathOf(conversation))}
            data-testid="conversation-row"
            data-agent={conversation.agents.map(a => a.agent).join(' ')}
            data-conversation-id={conversation.id}
        >
            <TableCell className="max-w-0 w-1/2">
                {/* The link carries keyboard access; a click on the rest of the row leads to the same place. */}
                <Link to={pathOf(conversation)} className="block truncate font-medium" title={conversation.title} data-testid="conversation-title">
                    {conversation.title}
                </Link>
            </TableCell>
            <TableCell className="truncate text-muted-foreground" data-testid="conversation-agent-name">
                {conversation.agents.map(a => a.name).join(', ')}
            </TableCell>
            <TableCell className="whitespace-nowrap text-muted-foreground" data-testid="conversation-date">
                {lastMessageLabel(conversation.updatedAt, now)}
            </TableCell>
            {/* The menu does not reopen the conversation: its click stops at the cell. */}
            <TableCell className="w-10 text-right" onClick={e => e.stopPropagation()}>
                <ConversationMenu
                    label={t('conversationMenuOf', { title: conversation.title })}
                    title={conversation.title}
                    archived={conversation.archived}
                    onRename={title => gestures.onRename(conversation, title)}
                    onArchive={() => gestures.onSetArchived(conversation, true)}
                    onUnarchive={() => gestures.onSetArchived(conversation, false)}
                />
            </TableCell>
        </TableRow>
    );
}

export function ConversationTable({ rows, gestures }: { rows: ConversationSummary[]; gestures: RowGestures }) {
    const { t } = useTranslation();
    const now = useMemo(() => new Date(), []);
    return (
        <Table className="table-fixed">
            <TableHeader>
                <TableRow>
                    <TableHead className="w-1/2">{t('conversations.columns.title')}</TableHead>
                    <TableHead>{t('conversations.columns.agent')}</TableHead>
                    <TableHead>{t('conversations.columns.lastMessage')}</TableHead>
                    <TableHead className="w-10">
                        <span className="sr-only">{t('conversations.columns.actions')}</span>
                    </TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {rows.map(conversation => (
                    <ConversationRow key={conversation.id} conversation={conversation} now={now} gestures={gestures} />
                ))}
            </TableBody>
        </Table>
    );
}
