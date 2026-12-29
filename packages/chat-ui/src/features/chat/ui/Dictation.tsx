// Dictation in the composer: the microphone, offered only where Marie's computer recognises her language itself; the
// download of that language, asked for once; what the chat tells her while it listens or when it heard nothing; and
// her choice to send as soon as she stops.
import { ComposerPrimitive, useAui, useAuiState } from '@assistant-ui/react';
import { Notice } from 'core-ui/Feedback';
import { Button } from 'core-ui/primitives/button';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from 'core-ui/primitives/dropdown-menu';
import { ChevronUpIcon, MicIcon, SquareIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { Dictation } from '../model/useDictation.ts';
import { usePreferences } from '../model/usePreferences.ts';

const useListening = () => useAuiState(s => s.composer.dictation !== undefined);

type SendWhenStopsProps = {
    dictation: Dictation;
    /** False while the message goes to no agent: it stays in the message box. */
    canLeave: (text: string) => boolean;
};

function SendWhenStopsChoice({ dictation, canLeave }: SendWhenStopsProps) {
    const { t } = useTranslation();
    const aui = useAui();
    const { preferences, choose } = usePreferences();
    const sendWhenStops = preferences?.sendWhenDictationStops ?? false;
    // Read when Marie stops, without listening again each time the agents she can write to change.
    const leaves = useRef(canLeave);
    leaves.current = canLeave;
    useEffect(() => {
        if (!sendWhenStops) return undefined;
        return dictation.onHeard(() => {
            const composer = aui.composer();
            if (leaves.current(composer.getState().text)) composer.send();
        });
    }, [sendWhenStops, dictation.onHeard, aui]);
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon-sm" className="rounded-full" />}
                aria-label={t('dictation.settings')}
                title={t('dictation.settings')}
                data-testid="dictation-settings"
            >
                <ChevronUpIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" className="min-w-64">
                <DropdownMenuCheckboxItem
                    checked={sendWhenStops}
                    disabled={!preferences}
                    onCheckedChange={checked => void choose({ sendWhenDictationStops: checked })}
                    data-testid="send-when-dictation-stops"
                >
                    {t('dictation.sendWhenStops')}
                </DropdownMenuCheckboxItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** Microphone of the composer; before the language is on the computer, it asks for the download instead. */
export function DictationControls({ dictation, disabled, canLeave }: SendWhenStopsProps & { disabled: boolean }) {
    const { t } = useTranslation();
    const listening = useListening();
    if (dictation.offer === 'none') return null;
    const microphone = {
        'aria-label': t('dictation.start'),
        title: t('dictation.start'),
        size: 'icon',
        variant: 'ghost',
        className: 'rounded-full',
        disabled,
        'data-testid': 'dictation-start'
    } as const;
    return (
        <>
            <SendWhenStopsChoice dictation={dictation} canLeave={canLeave} />
            {listening ? (
                <ComposerPrimitive.StopDictation
                    render={
                        <Button
                            aria-label={t('dictation.stop')}
                            title={t('dictation.stop')}
                            size="icon"
                            variant="destructive"
                            className="rounded-full"
                            data-testid="dictation-stop"
                        />
                    }
                >
                    <SquareIcon className="fill-current" />
                </ComposerPrimitive.StopDictation>
            ) : dictation.offer === 'available' ? (
                <ComposerPrimitive.Dictate render={<Button {...microphone} />}>
                    <MicIcon />
                </ComposerPrimitive.Dictate>
            ) : (
                <Button {...microphone} onClick={dictation.askDownload}>
                    <MicIcon />
                </Button>
            )}
        </>
    );
}

function languageName(lang: string, displayLanguage: string): string {
    return new Intl.DisplayNames([displayLanguage], { type: 'language' }).of(lang) ?? lang;
}

/** What the chat tells Marie about dictation, above the message box. */
export function DictationNotices({ dictation }: { dictation: Dictation }) {
    const { t, i18n } = useTranslation();
    const listening = useListening();
    const askingDownload = dictation.askingDownload && dictation.offer !== 'available';
    // Only these notices name the language.
    const language = askingDownload || dictation.problem ? languageName(dictation.lang, i18n.resolvedLanguage ?? 'en') : '';
    return (
        <>
            {listening && (
                <Notice tone="info" data-testid="dictation-listening">
                    {t('dictation.listening')}
                </Notice>
            )}
            {askingDownload && (
                <Notice tone="info" data-testid="dictation-download" data-lang={dictation.lang}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>{t('dictation.downloadAsk', { language })}</span>
                        <Button
                            size="sm"
                            disabled={dictation.offer === 'downloading'}
                            onClick={() => void dictation.install()}
                            data-testid="dictation-download-start"
                        >
                            {dictation.offer === 'downloading' ? t('dictation.downloading') : t('dictation.download')}
                        </Button>
                    </div>
                </Notice>
            )}
            {dictation.problem && (
                <Notice tone="warning" data-testid="dictation-problem" data-problem={dictation.problem}>
                    {t(`dictation.problem.${dictation.problem}`, { language })}
                </Notice>
            )}
        </>
    );
}
