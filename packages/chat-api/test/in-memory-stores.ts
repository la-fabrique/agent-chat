// The chat's database in memory, behaving like the PostgreSQL stores on what the use cases rely on.
import type { ConversationStore, MessageStore } from '../src/conversations/application/ports.ts';
import type { Conversation } from '../src/conversations/domain/conversation.ts';
import { comesAfter, newestFirst } from '../src/conversations/domain/conversation-page.ts';
import type { FileContent } from '../src/conversations/domain/file.ts';
import type { ChatMessage } from '../src/conversations/domain/message.ts';
import { conversationMentions } from '../src/conversations/domain/search.ts';
import type { PreferenceStore } from '../src/preferences/application/ports.ts';
import type { Preferences } from '../src/preferences/domain/preferences.ts';
import { ChatError } from '../src/shared/errors.ts';

/** With the messages of the conversations, so that a search looks through them as the database does. */
export function inMemoryConversations(messages?: MessageStore): ConversationStore {
    const rows = new Map<string, Conversation>();
    return {
        create: async c => {
            const existing = rows.get(c.id);
            if (!existing) rows.set(c.id, c);
            return existing ?? c;
        },
        addAgent: async (id, agent) => {
            const existing = rows.get(id) as Conversation;
            const updated = existing.agents.some(a => a.agent === agent.agent) ? existing : { ...existing, agents: [...existing.agents, agent] };
            rows.set(id, updated);
            return updated;
        },
        // Like the database update: going on with a conversation dates it and unarchives it; the person's first
        // message titles a conversation not listed yet, and lists it.
        resume: async (id, { title, listed, at }) => {
            const existing = rows.get(id);
            if (!existing) throw new ChatError('unknown_conversation');
            const resumed = { ...existing, updatedAt: at, archived: false, title: existing.listed ? existing.title : title, listed: existing.listed || listed };
            rows.set(id, resumed);
            return resumed;
        },
        listFor: async ({ owner, archived, search, after, limit }) => {
            const page = [...rows.values()].filter(r => r.owner === owner && r.archived === archived && r.listed && (!after || comesAfter(r, after)));
            const found = [];
            for (const r of page) if (!search || conversationMentions(r, (await messages?.list(r.id)) ?? [], search)) found.push(r);
            return found.sort(newestFirst).slice(0, limit);
        },
        find: async id => rows.get(id),
        remove: async id => {
            rows.delete(id);
        },
        setArchived: async (id, archived) => {
            const updated = { ...(rows.get(id) as Conversation), archived };
            rows.set(id, updated);
            return updated;
        },
        setCustomTitle: async (id, customTitle) => {
            const { customTitle: _previous, ...rest } = rows.get(id) as Conversation;
            const updated = customTitle === undefined ? rest : { ...rest, customTitle };
            rows.set(id, updated);
            return updated;
        }
    };
}

export function inMemoryMessages(): MessageStore {
    const byConversation = new Map<string, ChatMessage[]>();
    const files = new Map<string, FileContent[]>();
    const of = (conversationId: string) => byConversation.get(conversationId) ?? [];
    return {
        list: async conversationId => of(conversationId).map(m => ({ ...m })),
        startTurn: async (conversationId, message, attached, asked) => {
            if (!files.has(`${conversationId}/${message.id}`)) files.set(`${conversationId}/${message.id}`, attached);
            const messages = of(conversationId);
            const index = messages.findIndex(m => m.id === message.id);
            const kept = messages[index] ?? message;
            const named = asked && !kept.to?.includes(asked.agent) ? { ...kept, to: [...(kept.to ?? []), asked.agent] } : kept;
            const before = index === -1 ? messages : messages.slice(0, index);
            const after = index === -1 ? [] : messages.slice(index + 1).filter(m => !asked || m.agent !== asked.agent);
            byConversation.set(conversationId, [...before, named, ...after]);
        },
        removeGreeting: async (conversationId, agent) => {
            byConversation.set(
                conversationId,
                of(conversationId).filter(m => m.agent !== agent)
            );
        },
        fileContents: async (conversationId, fileIds) =>
            [...files].flatMap(([key, kept]) => (key.startsWith(`${conversationId}/`) ? kept.filter(file => fileIds.includes(file.id)) : [])),
        saveReply: async (conversationId, reply) => {
            const messages = of(conversationId);
            const index = messages.findIndex(m => m.id === reply.id);
            if (index === -1) byConversation.set(conversationId, [...messages, reply]);
            else if (messages[index]?.role === 'assistant' && !messages[index]?.question && !messages[index]?.action && !messages[index]?.reasoning)
                messages[index] = reply;
        },
        saveQuestion: async (conversationId, question) => {
            const messages = of(conversationId);
            if (messages.some(m => m.id === question.id)) throw new Error('duplicate key');
            byConversation.set(conversationId, [...messages, question]);
        },
        saveAction: async (conversationId, action) => {
            const messages = of(conversationId);
            const index = messages.findIndex(m => m.id === action.id);
            if (index === -1) byConversation.set(conversationId, [...messages, action]);
            else if (messages[index]?.action) messages[index] = action;
        },
        saveReasoning: async (conversationId, reasoning) => {
            const messages = of(conversationId);
            const index = messages.findIndex(m => m.id === reasoning.id);
            if (index === -1) byConversation.set(conversationId, [...messages, reasoning]);
            else if (messages[index]?.reasoning) messages[index] = reasoning;
        },
        saveAnswer: async (conversationId, questionId, choice) => {
            const messages = of(conversationId);
            const index = messages.findIndex(m => m.id === questionId && m.question && m.question.answer === undefined);
            const asked = messages[index];
            if (!asked?.question) throw new ChatError('question_answered');
            messages[index] = { ...asked, question: { ...asked.question, answer: choice } };
        },
        withdrawAnswer: async (conversationId, questionId) => {
            const messages = of(conversationId);
            const index = messages.findIndex(m => m.id === questionId && m.question);
            const asked = messages[index];
            if (!asked?.question) return;
            const { answer: _answer, ...question } = asked.question;
            messages[index] = { ...asked, question };
        }
    };
}

export function inMemoryPreferences(): PreferenceStore {
    const rows = new Map<string, Preferences>();
    return { find: async owner => rows.get(owner), save: async (owner, preferences) => void rows.set(owner, preferences) };
}
