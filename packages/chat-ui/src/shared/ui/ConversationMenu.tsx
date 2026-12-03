// Menu of a conversation, on hover in the list as well as in the header of the shown conversation: rename it (in a
// dialog, pre-filled with its title), archive it, or unarchive it if it is archived.
import { Button } from 'core-ui/primitives/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from 'core-ui/primitives/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from 'core-ui/primitives/dropdown-menu';
import { Input } from 'core-ui/primitives/input';
import { ArchiveIcon, ArchiveRestoreIcon, EllipsisIcon, PencilIcon } from 'lucide-react';
import { type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type ConversationMenuProps = {
    /** Accessible name of the button that opens the menu. */
    label: string;
    title: string;
    archived: boolean;
    onRename: (title: string) => void;
    onArchive: () => void;
    onUnarchive: () => void;
    /** Element that opens the menu, given its accessible name and icon; a ghost icon button by default. */
    trigger?: ReactElement;
};

function RenameDialog({
    title,
    open,
    onOpenChange,
    onRename
}: {
    title: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onRename: (title: string) => void;
}) {
    const { t } = useTranslation();
    const [draft, setDraft] = useState(title);
    const submit = (e: FormEvent) => {
        e.preventDefault();
        onRename(draft);
        onOpenChange(false);
    };
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent closeLabel={t('rename.close')}>
                <form onSubmit={submit} className="flex flex-col gap-4">
                    <DialogHeader>
                        <DialogTitle>{t('rename.title')}</DialogTitle>
                        <DialogDescription>{t('rename.description')}</DialogDescription>
                    </DialogHeader>
                    <Input aria-label={t('rename.field')} value={draft} maxLength={80} autoFocus onChange={e => setDraft(e.target.value)} />
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                            {t('rename.cancel')}
                        </Button>
                        <Button type="submit">{t('rename.action')}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function ConversationMenu({
    label,
    title,
    archived,
    onRename,
    onArchive,
    onUnarchive,
    trigger = <Button variant="ghost" size="icon-sm" className="shrink-0" />
}: ConversationMenuProps) {
    const { t } = useTranslation();
    const [renaming, setRenaming] = useState(false);
    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger render={trigger} aria-label={label}>
                    <EllipsisIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-48">
                    <DropdownMenuItem onClick={() => setRenaming(true)}>
                        <PencilIcon />
                        {t('rename.action')}
                    </DropdownMenuItem>
                    {archived ? (
                        <DropdownMenuItem onClick={onUnarchive}>
                            <ArchiveRestoreIcon />
                            {t('unarchive')}
                        </DropdownMenuItem>
                    ) : (
                        <DropdownMenuItem onClick={onArchive}>
                            <ArchiveIcon />
                            {t('archive')}
                        </DropdownMenuItem>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
            {/* Remounted at each opening: the draft starts again from the current title. */}
            {renaming && <RenameDialog title={title} open={renaming} onOpenChange={setRenaming} onRename={onRename} />}
        </>
    );
}
