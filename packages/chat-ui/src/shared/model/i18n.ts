import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import HttpBackend from 'i18next-http-backend';
import { initReactI18next } from 'react-i18next';
import { readLanguages } from '../api/locales.ts';

/** The texts are files served beside the app, not part of its bundle: a language is added without a new build. */
export async function startI18n(): Promise<void> {
    const languages = await readLanguages();
    i18n.on('languageChanged', () => {
        document.documentElement.lang = i18n.resolvedLanguage ?? languages.fallback;
        document.title = i18n.t('appTitle');
    });
    await i18n
        .use(HttpBackend)
        .use(LanguageDetector)
        .use(initReactI18next)
        .init({
            supportedLngs: languages.supported,
            fallbackLng: languages.fallback,
            // fr-FR and fr-BE share one file.
            load: 'languageOnly',
            // The company's texts, mounted by the deployment, come first: they name its own links to other apps and
            // may replace any text of the chat. A language without them falls back on the chat's.
            ns: ['company', 'chat'],
            defaultNS: 'company',
            fallbackNS: 'chat',
            // The company's texts sit in a folder of their own, mounted whole without touching the chat's.
            backend: { loadPath: (_: string[], [ns]: string[]) => (ns === 'company' ? '/company-locales/{{lng}}.json' : '/locales/{{lng}}/{{ns}}.json') },
            // ?lng=de tries a language whatever the browser says; nothing is remembered between visits.
            detection: { order: ['querystring', 'navigator'], caches: [] },
            // React already escapes what it renders.
            interpolation: { escapeValue: false }
        });
}
