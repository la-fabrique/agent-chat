// Dictation in the language of Marie's browser: whether her computer can recognise it, its download, the dictations
// under way (cancelled when she leaves the conversation: the chat never keeps listening behind her back) and what
// went wrong with the last one.
import type { DictationAdapter } from '@assistant-ui/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type DictationEnd, type DictationOffer, dictationOffer, installLanguage, listenOnDevice } from './on-device-speech.ts';

/** What Marie is told about her last dictation or download. */
export type DictationProblem = 'microphone' | 'failed' | 'noWords' | 'download';

export type Dictation = {
    lang: string;
    offer: DictationOffer;
    adapter: DictationAdapter;
    install: () => Promise<void>;
    /** Marie asked for the microphone before her language was on her computer: the chat asks for the download. */
    askingDownload: boolean;
    askDownload: () => void;
    problem?: DictationProblem;
    /** Called after each dictation that heard words, once they are in the message box. */
    onHeard: (callback: () => void) => () => void;
};

function problemOf(end: DictationEnd): DictationProblem | undefined {
    return end.failure ?? (end.heard ? undefined : 'noWords');
}

/** `conversation` identifies the conversation shown: leaving it stops listening. */
export function useDictation(conversation: string): Dictation {
    // The browser's language, not the chat's: Marie speaks the language she set her browser in.
    const lang = navigator.language;
    const [offer, setOffer] = useState<DictationOffer>('none');
    const [problem, setProblem] = useState<DictationProblem>();
    const [askingDownload, setAskingDownload] = useState(false);
    const sessions = useRef(new Set<DictationAdapter.Session>());
    const heardListeners = useRef(new Set<() => void>());

    useEffect(() => {
        let shown = true;
        void dictationOffer(lang).then(found => shown && setOffer(found));
        return () => {
            shown = false;
        };
    }, []);

    // biome-ignore lint/correctness/useExhaustiveDependencies: a dictation belongs to the conversation it started in.
    useEffect(() => {
        const listening = sessions.current;
        return () => {
            for (const session of listening) session.cancel();
            listening.clear();
        };
    }, [conversation]);

    const adapter = useMemo<DictationAdapter>(
        () => ({
            listen: () => {
                setProblem(undefined);
                const session = listenOnDevice(lang, end => {
                    sessions.current.delete(session);
                    setProblem(problemOf(end));
                    // After assistant-ui has put the last words in the message box.
                    if (end.heard)
                        setTimeout(() => {
                            for (const callback of heardListeners.current) callback();
                        });
                });
                sessions.current.add(session);
                return session;
            }
        }),
        []
    );

    const install = useCallback(async () => {
        setProblem(undefined);
        setOffer('downloading');
        const installed = await installLanguage(lang);
        setOffer(installed ? 'available' : await dictationOffer(lang));
        if (!installed) setProblem('download');
    }, []);

    const askDownload = useCallback(() => setAskingDownload(true), []);

    const onHeard = useCallback((callback: () => void) => {
        heardListeners.current.add(callback);
        return () => void heardListeners.current.delete(callback);
    }, []);

    return { lang, offer, adapter, install, askingDownload, askDownload, problem, onHeard };
}
