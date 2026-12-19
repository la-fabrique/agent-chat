// Composer of a message: the agents it names, its text, dictated or typed, the files attached with the button or
// dropped on the conversation, send or stop. Among several agents, a message that names none is announced as one
// nobody will reply to.
// A file the chat refuses is named at once; files too many or too heavy together keep the message from leaving.
import { ComposerPrimitive, useAuiState } from '@assistant-ui/react';
import { ErrorAlert } from 'core-ui/Feedback';
import { Button } from 'core-ui/primitives/button';
import { Tooltip, TooltipContent, TooltipTrigger } from 'core-ui/primitives/tooltip';
import { ArrowUpIcon, PaperclipIcon, SquareIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fileSizeLabel } from '../../../shared/model/file-size.ts';
import { MAX_FILES, MAX_TOTAL_BYTES, refusalOf } from '../model/files.ts';
import type { Dictation } from '../model/useDictation.ts';
import { DictationControls, DictationNotices } from './Dictation.tsx';
import { ComposerFiles } from './FileTiles.tsx';
import { NamedAgents, type Recipients } from './NamedAgents.tsx';

function AttachButton() {
    const { t } = useTranslation();
    return (
        <Tooltip>
            <TooltipTrigger
                render={
                    <ComposerPrimitive.AddAttachment
                        render={<Button aria-label={t('files.attach')} size="icon" variant="ghost" className="rounded-full" data-testid="attach" />}
                    />
                }
            >
                <PaperclipIcon />
            </TooltipTrigger>
            <TooltipContent data-testid="accepted-files">{t('files.accepted', { max: MAX_FILES, size: fileSizeLabel(MAX_TOTAL_BYTES) })}</TooltipContent>
        </Tooltip>
    );
}

/** Why the files attached cannot leave together, said in Marie's words; undefined when they can. */
function useFilesRefusal(): string | undefined {
    const { t } = useTranslation();
    // The list itself is selected: a list built in the selector would be new on every read, and redraw without end.
    const attachments = useAuiState(s => s.composer.attachments);
    const refusal = refusalOf(attachments.map(attachment => ({ size: attachment.file?.size ?? 0 })));
    if (refusal === 'tooMany') return t('files.tooMany', { max: MAX_FILES });
    if (refusal === 'tooLarge') return t('files.tooLarge', { size: fileSizeLabel(MAX_TOTAL_BYTES) });
    return undefined;
}

/** What the message box says of whom the message is for. */
function usePlaceholder({ agents, named }: Recipients): string {
    const { t } = useTranslation();
    if (!agents.length) return t('composer.chooseAgent');
    const names = agents.filter(a => named.includes(a.agent)).map(a => a.name);
    return names.length ? t('composer.writeTo', { name: names.join(', ') }) : t('composer.writeToNone');
}

/** `onStop` is only given while a reply Marie can stop is written; `refused`: the name of the file last refused. */
export function Composer({
    recipients,
    sendable,
    dictation,
    onStop,
    refused
}: {
    recipients: Recipients;
    /** False while the message could not leave: Stop then takes the place of Send. */
    sendable: boolean;
    dictation: Dictation;
    onStop?: () => void;
    refused?: string;
}) {
    const { t } = useTranslation();
    const filesRefusal = useFilesRefusal();
    const placeholder = usePlaceholder(recipients);
    const hasAgent = recipients.agents.length > 0;
    const noneNamed = recipients.agents.length > 1 && recipients.named.length === 0;
    return (
        <div className="flex flex-col gap-1.5">
            <DictationNotices dictation={dictation} />
            {refused && <ErrorAlert data-testid="file-refusal">{t('files.refusedType', { name: refused })}</ErrorAlert>}
            {filesRefusal && <ErrorAlert data-testid="file-refusal">{filesRefusal}</ErrorAlert>}
            <ComposerPrimitive.Root className="flex flex-col gap-2 rounded-2xl border bg-card p-2 shadow-sm focus-within:ring-1 focus-within:ring-ring has-disabled:opacity-60">
                {hasAgent && <NamedAgents {...recipients} />}
                <ComposerFiles />
                <div className="flex items-end gap-2">
                    {hasAgent && <AttachButton />}
                    <ComposerPrimitive.Input
                        className="max-h-[40svh] min-h-10 flex-1 resize-none bg-transparent px-2 py-2 outline-none"
                        placeholder={placeholder}
                        aria-label={t('composer.message')}
                        // Without an agent nothing can be sent: the composer is closed rather than keeping a text that will not leave.
                        disabled={!hasAgent}
                        submitMode={filesRefusal ? 'none' : 'enter'}
                    />
                    <DictationControls dictation={dictation} disabled={!hasAgent} />
                    {onStop && (
                        <Button
                            aria-label={t('composer.stop')}
                            title={t('composer.stop')}
                            size="icon"
                            variant="secondary"
                            className="rounded-full"
                            onClick={onStop}
                        >
                            <SquareIcon className="fill-current" />
                        </Button>
                    )}
                    {(sendable || !onStop) && (
                        <ComposerPrimitive.Send
                            disabled={!!filesRefusal}
                            render={<Button aria-label={t('composer.send')} title={t('composer.send')} size="icon" className="rounded-full" />}
                        >
                            <ArrowUpIcon />
                        </ComposerPrimitive.Send>
                    )}
                </div>
            </ComposerPrimitive.Root>
            {noneNamed ? (
                <p className="text-center text-xs font-medium text-warning" role="status" data-testid="none-named">
                    {t('composer.noneNamed')}
                </p>
            ) : (
                <p className="text-center text-xs text-muted-foreground">{t('composer.hint')}</p>
            )}
        </div>
    );
}
