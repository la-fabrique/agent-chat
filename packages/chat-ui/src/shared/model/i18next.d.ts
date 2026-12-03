// The French file is the reference: a key missing from it, or misspelled in the code, fails the type check.
import type chat from '../../../public/locales/fr/chat.json';

declare module 'i18next' {
    interface CustomTypeOptions {
        defaultNS: 'chat';
        resources: { chat: typeof chat };
    }
}
