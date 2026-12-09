// Files of a message as tiles: in the composer, each with a button to remove it before sending; under a sent message,
// each with a button to open the file. An image or a document by its icon, with its name and size.
import { AttachmentPrimitive, ComposerPrimitive } from '@assistant-ui/react';
import { Button } from 'core-ui/primitives/button';
import { DownloadIcon, FileTextIcon, ImageIcon, XIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { StoredFile } from '../../../shared/api/types.ts';
import { fileSizeLabel } from '../../../shared/model/file-size.ts';

function FileTile({ name, mimeType, size, action }: { name: string; mimeType: string; size?: number; action?: ReactNode }) {
    const Icon = mimeType.startsWith('image/') ? ImageIcon : FileTextIcon;
    return (
        <div className="flex max-w-60 items-center gap-2 rounded-xl border bg-card px-2.5 py-1.5 text-left text-sm" data-testid="file">
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium" data-testid="file-name">
                    {name}
                </span>
                {size !== undefined && <span className="text-xs text-muted-foreground">{fileSizeLabel(size)}</span>}
            </span>
            {action}
        </div>
    );
}

/** The files attached to the message Marie is writing. */
export function ComposerFiles() {
    const { t } = useTranslation();
    return (
        <div className="flex flex-wrap gap-2 empty:hidden" data-testid="composer-files">
            <ComposerPrimitive.Attachments>
                {({ attachment }) => (
                    <AttachmentPrimitive.Root>
                        <FileTile
                            name={attachment.name}
                            mimeType={attachment.contentType ?? ''}
                            size={attachment.file?.size}
                            action={
                                <AttachmentPrimitive.Remove
                                    render={<Button size="icon-xs" variant="ghost" aria-label={t('files.remove', { name: attachment.name })} />}
                                >
                                    <XIcon />
                                </AttachmentPrimitive.Remove>
                            }
                        />
                    </AttachmentPrimitive.Root>
                )}
            </ComposerPrimitive.Attachments>
        </div>
    );
}

/** The files of a sent message, each with a button to open it; `onOpen` absent while the chat has not kept them yet. */
export function MessageFiles({ files, onOpen }: { files: StoredFile[]; onOpen?: (file: StoredFile) => void }) {
    const { t } = useTranslation();
    return (
        <ul className="flex flex-wrap justify-end gap-2" aria-label={t('files.attached')}>
            {files.map(file => (
                <li key={file.id}>
                    <FileTile
                        {...file}
                        action={
                            onOpen && (
                                <Button size="icon-xs" variant="ghost" aria-label={t('files.open', { name: file.name })} onClick={() => onOpen(file)}>
                                    <DownloadIcon />
                                </Button>
                            )
                        }
                    />
                </li>
            ))}
        </ul>
    );
}
