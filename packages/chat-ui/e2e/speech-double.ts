// Double of the browser's speech recognition, installed in every page: a headless browser has neither microphone nor
// recognition. The scenario sets what Marie's browser can do (kept in sessionStorage, so it holds across reloads and
// sign-ins), then speaks through it; the double records how the chat asked to listen, so the steps prove the
// recognition ran on the computer, in the browser's language.
import type { BrowserContext, Page } from '@playwright/test';
import { reloadChat } from './chat-page.ts';

/** What Marie's browser can do: recognise on the computer, only through an outside service, or not at all. */
export type SpeechSetup = {
    recognition: 'on-device' | 'outside-service' | 'none';
    /** Languages already on the computer, and those it can download. */
    installed: string[];
    downloadable: string[];
    microphone: 'allowed' | 'refused';
    /** The browser's language; the list of preferred languages stays English, and so does the chat's interface. */
    language?: string;
};

/** One listening the chat started: how it asked, and whether it is still on. */
export type Listening = { lang: string; processLocally: boolean; continuous: boolean; interimResults: boolean; on: boolean };

type SpeechRecord = {
    available: { langs: string[]; processLocally: boolean }[];
    installed: { langs: string[]; processLocally: boolean }[];
    listenings: Listening[];
};

type SpeechControl = SpeechRecord & { say: (text: string, final: boolean) => void };

const STORAGE_KEY = 'speech-double';

const DEFAULT_SETUP: SpeechSetup = { recognition: 'on-device', installed: ['en-US', 'fr-FR'], downloadable: [], microphone: 'allowed' };

/** Runs in the page before the chat: everything it needs is inside, or given. */
function speechDouble({ key, fallback }: { key: string; fallback: SpeechSetup }): void {
    type Result = { isFinal: boolean; 0: { transcript: string }; length: 1 };
    type Handlers = Record<'onstart' | 'onresult' | 'onerror' | 'onend', ((event?: unknown) => void) | null>;
    const setup: SpeechSetup = JSON.parse(sessionStorage.getItem(key) ?? JSON.stringify(fallback));
    const record: SpeechControl = { available: [], installed: [], listenings: [], say: () => {} };
    (window as unknown as { __speech: SpeechControl }).__speech = record;
    if (setup.language) {
        const language = setup.language;
        Object.defineProperty(navigator, 'language', { get: () => language });
    }
    const speech = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    delete speech.webkitSpeechRecognition;
    if (setup.recognition === 'none') {
        delete speech.SpeechRecognition;
        return;
    }
    let active: { recognition: Handlers; listening: Listening; results: Result[] } | undefined;
    const finish = (error?: string) => {
        const current = active;
        if (!current) return;
        active = undefined;
        current.listening.on = false;
        if (error) current.recognition.onerror?.({ error });
        current.recognition.onend?.();
    };
    // As a real recognition does, an event carries the results from the first one that changed.
    const publish = (resultIndex: number) => active?.recognition.onresult?.({ resultIndex, results: active.results });
    record.say = (text, final) => {
        if (!active) throw new Error('the chat is not listening');
        const last = active.results.at(-1);
        const result: Result = { isFinal: final, 0: { transcript: text }, length: 1 };
        if (last && !last.isFinal) active.results[active.results.length - 1] = result;
        else active.results.push(result);
        publish(active.results.length - 1);
    };
    class SpeechRecognitionDouble implements Handlers {
        lang = '';
        continuous = false;
        interimResults = false;
        processLocally = false;
        onstart: Handlers['onstart'] = null;
        onresult: Handlers['onresult'] = null;
        onerror: Handlers['onerror'] = null;
        onend: Handlers['onend'] = null;
        start() {
            const listening: Listening = {
                lang: this.lang,
                processLocally: this.processLocally,
                continuous: this.continuous,
                interimResults: this.interimResults,
                on: true
            };
            record.listenings.push(listening);
            active = { recognition: this, listening, results: [] };
            setTimeout(() => (setup.microphone === 'refused' ? finish('not-allowed') : this.onstart?.()));
        }
        stop() {
            // As a real recognition does, the words still being recognised become final before the end.
            setTimeout(() => {
                if (!active) return;
                const pending = active.results.findIndex(r => !r.isFinal);
                if (pending >= 0) {
                    active.results = active.results.map(r => ({ ...r, isFinal: true }));
                    publish(pending);
                }
                finish();
            });
        }
        abort() {
            setTimeout(() => finish('aborted'));
        }
        static available(options: { langs: string[]; processLocally: boolean }) {
            record.available.push(options);
            const [lang = ''] = options.langs;
            if (setup.installed.includes(lang)) return Promise.resolve('available');
            return Promise.resolve(setup.downloadable.includes(lang) ? 'downloadable' : 'unavailable');
        }
        static install(options: { langs: string[]; processLocally: boolean }) {
            record.installed.push(options);
            setup.installed.push(...options.langs);
            sessionStorage.setItem(key, JSON.stringify(setup));
            return Promise.resolve(true);
        }
    }
    // A recognition that cannot promise to stay on the computer: no available() nor install().
    speech.SpeechRecognition =
        setup.recognition === 'outside-service'
            ? Object.assign(class extends SpeechRecognitionDouble {}, { available: undefined, install: undefined })
            : SpeechRecognitionDouble;
}

/** Every page of the context starts with the double, set as the scenario left it. */
export async function installSpeechDouble(context: BrowserContext): Promise<void> {
    await context.addInitScript(speechDouble, { key: STORAGE_KEY, fallback: DEFAULT_SETUP });
}

/** Sets what Marie's browser can do; the page loads again to take it. */
export async function setUpSpeech(page: Page, change: Partial<SpeechSetup>): Promise<void> {
    await page.evaluate(
        ({ key, change, fallback }) => {
            const current = JSON.parse(sessionStorage.getItem(key) ?? JSON.stringify(fallback));
            sessionStorage.setItem(key, JSON.stringify({ ...current, ...change }));
        },
        { key: STORAGE_KEY, change, fallback: DEFAULT_SETUP }
    );
    await reloadChat(page);
}

export const speechRecord = (page: Page): Promise<SpeechRecord> =>
    page.evaluate(() => {
        const { available, installed, listenings } = (window as unknown as { __speech: SpeechRecord }).__speech;
        return { available, installed, listenings };
    });

/** Marie's words, partial while she speaks, final once she has said them. */
export const say = (page: Page, text: string, final: boolean): Promise<void> =>
    page.evaluate(({ text, final }) => (window as unknown as { __speech: SpeechControl }).__speech.say(text, final), { text, final });
