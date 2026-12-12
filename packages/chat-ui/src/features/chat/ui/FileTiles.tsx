// Files of a message as tiles: in the composer, each with a button to remove it before sending; under a sent message,
// each with a button to open the file. An image or a document by its icon, with its name and size.
import { AttachmentPrimitive, ComposerPrimitive } from '@assistant-ui/react';
import { FileChip } from 'core-ui/FileUpload';
import { Button } from 'core-ui/primitives/button';
import { DownloadIcon, XIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { StoredFile } from '../../../shared/api/types.ts';

/** The files attached to the message Marie is writing. */
export function ComposerFiles() {
    const { t, i18n } = useTranslation();
    return (
        <div className="flex flex-wrap gap-2 empty:hidden" data-testid="composer-files">
            <ComposerPrimitive.Attachments>
                {({ attachment }) => (
                    <AttachmentPrimitive.Root>
                        <FileChip
                            name={attachment.name}
                            type={attachment.contentType}
                            size={attachment.file?.size}
                            locale={i18n.resolvedLanguage}
                            actions={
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
    const { t, i18n } = useTranslation();
    return (
        <ul className="flex flex-wrap justify-end gap-2" aria-label={t('files.attached')}>
            {files.map(file => (
                <FileChip
                    key={file.id}
                    render={<li />}
                    name={file.name}
                    type={file.mimeType}
                    size={file.size}
                    locale={i18n.resolvedLanguage}
                    actions={
                        onOpen && (
                            <Button size="icon-xs" variant="ghost" aria-label={t('files.open', { name: file.name })} onClick={() => onOpen(file)}>
                                <DownloadIcon />
                            </Button>
                        )
                    }
                />
            ))}
        </ul>
    );
}
