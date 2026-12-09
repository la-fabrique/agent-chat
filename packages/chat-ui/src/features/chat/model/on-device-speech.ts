// Speech recognition run by the browser on the person's computer: her voice never leaves it. Only a browser that
// can promise this (SpeechRecognition.available with processLocally) is used; a recognition that may send the voice
// to an outside service is treated as no recognition at all. assistant-ui's own WebSpeechDictationAdapter cannot ask
// for that, nor tell a refused microphone from another failure, hence this session.
import type { DictationAdapter } from '@assistant-ui/react';

/** How far the browser is from recognising a language on the computer; `none` when it never will. */
export type DictationOffer = 'none' | 'downloadable' | 'downloading' | 'available';

/** Why a dictation ended without words: the microphone is closed to the chat, or the recognition failed. */
export type DictationFailure = 'microphone' | 'failed';

/** End of a dictation Marie did not cancel: what was heard, or why nothing could be. */
export type DictationEnd = { heard: boolean; failure?: DictationFailure };

type OnDeviceOptions = { langs: string[]; processLocally: true };

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionResultEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type RecognitionErrorEvent = { error: string };

type Recognition = {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    processLocally: boolean;
    onstart: (() => void) | null;
    onresult: ((event: RecognitionResultEvent) => void) | null;
    onerror: ((event: RecognitionErrorEvent) => void) | null;
    onend: (() => void) | null;
    start(): void;
    stop(): void;
    abort(): void;
};

type OnDeviceRecognition = {
    new (): Recognition;
    available(options: OnDeviceOptions): Promise<Exclude<DictationOffer, 'none'> | 'unavailable'>;
    install(options: OnDeviceOptions): Promise<boolean>;
};

type SpeechWindow = { SpeechRecognition?: Partial<OnDeviceRecognition>; webkitSpeechRecognition?: Partial<OnDeviceRecognition> };

function onDeviceRecognition(): OnDeviceRecognition | undefined {
    const speech = window as unknown as SpeechWindow;
    const recognition = speech.SpeechRecognition ?? speech.webkitSpeechRecognition;
    return typeof recognition?.available === 'function' && typeof recognition.install === 'function' ? (recognition as OnDeviceRecognition) : undefined;
}

export async function dictationOffer(lang: string): Promise<DictationOffer> {
    const recognition = onDeviceRecognition();
    if (!recognition) return 'none';
    const availability = await recognition.available({ langs: [lang], processLocally: true }).catch(() => 'unavailable' as const);
    return availability === 'unavailable' ? 'none' : availability;
}

/** Downloads the language to the computer; must follow a click of Marie's. */
export async function installLanguage(lang: string): Promise<boolean> {
    const recognition = onDeviceRecognition();
    return recognition ? recognition.install({ langs: [lang], processLocally: true }).catch(() => false) : false;
}

const MICROPHONE_ERRORS = new Set(['not-allowed', 'audio-capture']);

type Listeners<T> = Set<(value: T) => void>;

function subscribe<T>(listeners: Listeners<T>, callback: (value: T) => void): () => void {
    listeners.add(callback);
    return () => void listeners.delete(callback);
}

/** Final words each on their own, the words still being recognised as one interim text. */
function resultsOf(event: RecognitionResultEvent): DictationAdapter.Result[] {
    const results = Array.from(event.results).slice(event.resultIndex);
    const finals = results.filter(r => r.isFinal).map(r => ({ transcript: r[0].transcript.trim(), isFinal: true }));
    const interim = results
        .filter(r => !r.isFinal)
        .map(r => r[0].transcript.trim())
        .join(' ');
    return interim ? [...finals, { transcript: interim, isFinal: false }] : finals;
}

/**
 * One dictation, as assistant-ui listens to it. `stop` resolves once the recognition has ended, after its last words:
 * what follows the stop (sending the message) sees them. A cancelled dictation reports no end.
 */
export function listenOnDevice(lang: string, onEnd: (end: DictationEnd) => void): DictationAdapter.Session {
    const recognition = onDeviceRecognition();
    if (!recognition) throw new Error('no speech recognition on this computer');
    const listening = new recognition();
    Object.assign(listening, { lang, continuous: true, interimResults: true, processLocally: true });
    const speech: Listeners<DictationAdapter.Result> = new Set();
    const starts: Listeners<void> = new Set();
    const ends: Listeners<DictationAdapter.Result> = new Set();
    let heard = false;
    let cancelled = false;
    let failure: DictationFailure | undefined;
    let ended: () => void = () => {};
    const end = new Promise<void>(resolve => (ended = resolve));
    const session: DictationAdapter.Session = {
        status: { type: 'starting' },
        stop: () => {
            listening.stop();
            return end;
        },
        cancel: () => {
            cancelled = true;
            listening.abort();
        },
        onSpeechStart: callback => subscribe(starts, callback),
        onSpeechEnd: callback => subscribe(ends, callback),
        onSpeech: callback => subscribe(speech, callback)
    };
    listening.onstart = () => {
        session.status = { type: 'running' };
        for (const callback of starts) callback();
    };
    listening.onresult = event => {
        for (const result of resultsOf(event)) {
            if (result.isFinal && result.transcript) heard = true;
            for (const callback of speech) callback(result);
        }
    };
    listening.onerror = event => {
        if (event.error === 'aborted' || event.error === 'no-speech') return;
        failure = MICROPHONE_ERRORS.has(event.error) ? 'microphone' : 'failed';
    };
    listening.onend = () => {
        session.status = { type: 'ended', reason: cancelled ? 'cancelled' : failure ? 'error' : 'stopped' };
        for (const callback of ends) callback({ transcript: '' });
        ended();
        if (!cancelled) onEnd({ heard, failure });
    };
    listening.start();
    return session;
}
