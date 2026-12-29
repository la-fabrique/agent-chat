// Composer of a message: its text, dictated or typed, where @ names the agents it is for, the files attached with the
// button or dropped on the conversation, send or stop. Among several agents, a message that names none cannot leave:
// nobody would reply to it. One that also names an agent still writing leaves without it: Marie is told before.
// A file the chat refuses is named at once; files too many or too heavy together keep the message from leaving.
import { ComposerPrimitive, useAuiState } from '@assistant-ui/react';
import { ErrorAlert } from 'core-ui/Feedback';
import { Button } from 'core-ui/primitives/button';
import { Tooltip, TooltipContent, TooltipTrigger } from 'core-ui/primitives/tooltip';
import { ArrowUpIcon, PaperclipIcon, SquareIcon } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { fileSizeLabel } from '../../../shared/model/file-size.ts';
import { MAX_FILES, MAX_TOTAL_BYTES, refusalOf } from '../model/files.ts';
import { busyNamed, recipientsOf } from '../model/named-agents.ts';
import type { Dictation } from '../model/useDictation.ts';
import { DictationControls, DictationNotices } from './Dictation.tsx';
import { ComposerFiles } from './FileTiles.tsx';
import { MentionList, type Recipients } from './MentionList.tsx';
import { MessageBox } from './MessageBox.tsx';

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

/** What the empty message box says of whom the message is for. */
function usePlaceholder({ agents, byDefault, addable }: Recipients): string {
    const { t } = useTranslation();
    if (!agents.length) return t('composer.chooseAgent');
    if (!byDefault) return t('composer.nameAgent');
    return t(addable.length ? 'composer.writeToOrAdd' : 'composer.writeTo', { name: byDefault.name });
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
    const box = useRef<HTMLTextAreaElement>(null);
    const filesRefusal = useFilesRefusal();
    const placeholder = usePlaceholder(recipients);
    const hasAgent = recipients.agents.length > 0;
    const goesTo = (text: string) => recipientsOf(text, recipients);
    const noneNamed = useAuiState(s => goesTo(s.composer.text).length === 0);
    // One value while the same agents are named: a list built in the selector would redraw without end.
    const busyNames = useAuiState(s =>
        busyNamed(s.composer.text, recipients)
            .map(({ name }) => name)
            .join('\n')
    );
    const started = useAuiState(s => !s.composer.isEmpty);
    const blocked = !!filesRefusal || noneNamed;
    return (
        <div className="flex flex-col gap-1.5">
            <DictationNotices dictation={dictation} />
            {refused && <ErrorAlert data-testid="file-refusal">{t('files.refusedType', { name: refused })}</ErrorAlert>}
            {filesRefusal && <ErrorAlert data-testid="file-refusal">{filesRefusal}</ErrorAlert>}
            <ComposerPrimitive.TriggerPopoverRoot>
                <ComposerPrimitive.Root className="group/composer relative flex flex-col gap-2 rounded-2xl border bg-card p-2 shadow-sm focus-within:ring-1 focus-within:ring-ring has-[textarea:disabled]:opacity-60">
                    <MentionList {...recipients} box={box} />
                    <ComposerFiles />
                    <div className="flex items-end gap-2">
                        {hasAgent && <AttachButton />}
                        <MessageBox
                            box={box}
                            agents={recipients.agents}
                            busy={recipients.busy}
                            offered={recipients.offered}
                            placeholder={placeholder}
                            aria-label={t('composer.message')}
                            // Without an agent nothing can be sent: the composer is closed rather than keeping a text that will not leave.
                            disabled={!hasAgent}
                            submitMode={blocked ? 'none' : 'enter'}
                        />
                        <DictationControls dictation={dictation} disabled={!hasAgent} canLeave={text => goesTo(text).length > 0} />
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
                                disabled={blocked}
                                render={<Button aria-label={t('composer.send')} title={t('composer.send')} size="icon" className="rounded-full" />}
                            >
                                <ArrowUpIcon />
                            </ComposerPrimitive.Send>
                        )}
                    </div>
                </ComposerPrimitive.Root>
            </ComposerPrimitive.TriggerPopoverRoot>
            {busyNames && (
                <div className="text-center text-xs font-medium text-warning" role="status" data-testid="busy-named">
                    {busyNames.split('\n').map(name => (
                        <p key={name}>{t('composer.busy', { name })}</p>
                    ))}
                </div>
            )}
            {hasAgent && noneNamed && started ? (
                <p className="text-center text-xs font-medium text-warning" role="status" data-testid="none-named">
                    {t('composer.noneNamed')}
                </p>
            ) : (
                <p className="text-center text-xs text-muted-foreground">{t('composer.hint')}</p>
            )}
        </div>
    );
}
