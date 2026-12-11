// What a search of the conversation list finds: the text as typed, upper and lower case aside, in what the person reads
// of a conversation. The database runs the same rule in its query.
import { type Conversation, shownTitle } from './conversation.ts';
import type { ChatMessage } from './message.ts';

/** The text contains the search, upper and lower case aside. */
export const mentions = (text: string, search: string): boolean => text.toLowerCase().includes(search.toLowerCase());

/** The person never reads the opening message, nor an action as text: neither is searched. */
const isSearched = (message: ChatMessage): boolean => !message.opening && !message.action;

/** The conversation mentions the search in its shown title or in one of its messages. */
export function conversationMentions(conversation: Conversation, messages: ChatMessage[], search: string): boolean {
    return mentions(shownTitle(conversation), search) || messages.some(m => isSearched(m) && mentions(m.text, search));
}
