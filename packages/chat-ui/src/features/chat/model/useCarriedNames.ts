// The next message starts with the agents the last one named, once they have replied. What Marie typed in the meantime
// is left as it is, and names she erased do not come back.
import { useAui } from '@assistant-ui/react';
import { useEffect, useRef } from 'react';
import { type Conversation, lastQuestion } from './conversation.ts';
import { mentionOf, namedAgents } from './named-agents.ts';

/** `awaiting`: Marie's messages whose replies have not all ended; `writing`: the agents writing a reply. */
export function useCarriedNames(conversation: Conversation, awaiting: string[], writing: string[]): void {
    const aui = useAui();
    const { threadId, agents } = conversation;
    const carried = useRef<{ threadId: string; question?: string; text: string }>({ threadId, text: '' });
    const question = lastQuestion(conversation);
    const replied = question && !awaiting.includes(question.id) && !question.to?.some(agent => writing.includes(agent));
    useEffect(() => {
        const composer = aui.composer();
        if (carried.current.threadId !== threadId) {
            // The message box outlives the conversation: names carried in the one Marie left mean nothing in this one.
            if (carried.current.text && composer.getState().text === carried.current.text) composer.setText('');
            carried.current = { threadId, text: '' };
        }
        if (!question || !replied || carried.current.question === question.id) return;
        const asked = agents.filter(({ agent }) => question.to?.includes(agent));
        const names = namedAgents(question.text, asked);
        const text = names.map(({ name }) => `${mentionOf(name)} `).join('');
        const untouched = !composer.getState().text;
        carried.current = { threadId, question: question.id, text: untouched ? text : '' };
        if (untouched && text) composer.setText(text);
    }, [aui, threadId, agents, question, replied]);
}
