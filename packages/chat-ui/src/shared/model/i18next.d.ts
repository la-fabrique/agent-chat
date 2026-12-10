// The French file is the reference: a key missing from it, or misspelled in the code, fails the type check.
// Typed against the chat's texts only: the company's, looked up first at run time, are not known when building, and
// typing the fallback between the two makes the check too deep for TypeScript.
import type chat from '../../../public/locales/fr/chat.json';

declare module 'i18next' {
    interface CustomTypeOptions {
        defaultNS: 'chat';
        resources: { chat: typeof chat };
    }
}
