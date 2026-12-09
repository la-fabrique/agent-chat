// Errors the chat shows to the person: a stable code for the interface, the HTTP status the API returns it with, and
// a title in each language the API speaks. The title is the only source of the shown label.
import type { Language } from './language.ts';

export type ChatErrorCode =
    | 'catalog_unavailable'
    | 'agent_not_offered'
    | 'agent_unreachable'
    | 'agent_error'
    | 'unknown_conversation'
    | 'empty_message'
    | 'reply_in_progress'
    | 'question_answered'
    | 'not_a_choice'
    | 'invalid_run'
    | 'invalid_page'
    | 'invalid_preferences'
    | 'not_signed_in'
    | 'internal_error';

const REASONS: Record<ChatErrorCode, { status: number; title: Record<Language, string> }> = {
    catalog_unavailable: { status: 502, title: { en: 'the list of agents is unavailable', fr: 'liste des agents indisponible' } },
    agent_not_offered: { status: 404, title: { en: 'this agent is no longer available', fr: "cet agent n'est plus disponible" } },
    agent_unreachable: { status: 502, title: { en: 'the agent cannot be reached', fr: 'agent injoignable' } },
    agent_error: { status: 502, title: { en: 'the agent failed', fr: "erreur de l'agent" } },
    unknown_conversation: { status: 404, title: { en: 'unknown conversation', fr: 'conversation inconnue' } },
    empty_message: { status: 400, title: { en: 'empty message', fr: 'message vide' } },
    reply_in_progress: { status: 409, title: { en: 'a reply is already being written', fr: 'une réponse est déjà en cours' } },
    question_answered: { status: 409, title: { en: 'this question is already answered', fr: 'cette question a déjà une réponse' } },
    not_a_choice: { status: 400, title: { en: 'this answer is not one of the choices', fr: 'cette réponse ne fait pas partie des choix' } },
    invalid_run: { status: 400, title: { en: 'invalid request', fr: 'requête invalide' } },
    invalid_page: { status: 400, title: { en: 'invalid page of the list', fr: 'page de la liste invalide' } },
    invalid_preferences: { status: 400, title: { en: 'invalid preferences', fr: 'préférences invalides' } },
    not_signed_in: { status: 401, title: { en: 'sign-in required', fr: 'connexion requise' } },
    internal_error: { status: 500, title: { en: 'internal error of the chat', fr: 'erreur interne du chat' } }
};

export const isChatErrorCode = (code: unknown): code is ChatErrorCode => typeof code === 'string' && Object.hasOwn(REASONS, code);

export const titleOf = (code: ChatErrorCode, language: Language): string => REASONS[code].title[language];

export class ChatError extends Error {
    readonly code: ChatErrorCode;
    readonly status: number;

    constructor(code: ChatErrorCode) {
        super(REASONS[code].title.en);
        this.code = code;
        this.status = REASONS[code].status;
    }
}

/** Problem Details body (RFC 9457): `code` is the stable key the web app may rely on, `title` is for the person. */
export function problemOf(code: ChatErrorCode, language: Language) {
    return {
        type: `https://la-fabrique.github.io/agent-chat/problems/${code.replaceAll('_', '-')}`,
        title: titleOf(code, language),
        status: REASONS[code].status,
        code
    };
}
