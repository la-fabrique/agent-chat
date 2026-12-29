// Errors the chat shows to the person: a stable code for the interface, the HTTP status the API returns it with, and
// a title in each language the API speaks. The title is the only source of the shown label.
import type { Language } from './language.ts';

export type ChatErrorCode =
    | 'catalog_unavailable'
    | 'agent_not_offered'
    | 'agent_unreachable'
    | 'agent_error'
    | 'agent_not_in_conversation'
    | 'unknown_conversation'
    | 'unknown_file'
    | 'empty_message'
    | 'no_agent_named'
    | 'too_many_files'
    | 'files_too_large'
    | 'file_type_refused'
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
    agent_not_in_conversation: { status: 409, title: { en: 'this agent is not in the conversation', fr: "cet agent n'est pas dans la conversation" } },
    unknown_conversation: { status: 404, title: { en: 'unknown conversation', fr: 'conversation inconnue' } },
    unknown_file: { status: 404, title: { en: 'unknown file', fr: 'fichier inconnu' } },
    empty_message: { status: 400, title: { en: 'empty message', fr: 'message vide' } },
    no_agent_named: { status: 400, title: { en: 'this message names no agent', fr: 'ce message ne nomme aucun agent' } },
    too_many_files: { status: 400, title: { en: 'up to 5 files per message', fr: '5 fichiers au plus par message' } },
    files_too_large: { status: 413, title: { en: 'the files are too large: 20 MB in all at most', fr: 'fichiers trop lourds : 20 Mo au plus en tout' } },
    file_type_refused: {
        status: 415,
        title: { en: 'this file is not of a type the chat accepts', fr: "ce fichier n'est pas d'un type que le chat accepte" }
    },
    reply_in_progress: { status: 409, title: { en: 'this agent is still writing its reply', fr: 'cet agent écrit encore sa réponse' } },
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
