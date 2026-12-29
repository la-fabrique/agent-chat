// How the agents of the conversation shown join it on the chat's side, which must hold an agent before its first run.
import { type RefObject, useCallback, useRef } from 'react';
import { api } from '../../../shared/api/client.ts';
import type { Conversation } from './conversation.ts';
import { withJoined, withRefused } from './joining-agents.ts';

export function useJoining(current: RefObject<Conversation>, update: (change: (c: Conversation) => Conversation) => void) {
    /** Agents the chat already holds for the conversation shown. */
    const joined = useRef(new Set<string>());

    /** These agents join the conversation, on the chat's side too, with the ones a failed greeting left out of it. */
    const join = useCallback(
        async (joining: string[]) => {
            update(c => withJoined(c, joining));
            const shown = current.current;
            const isShown = () => current.current.threadId === shown.threadId;
            try {
                for (const { agent } of shown.agents) {
                    if (joined.current.has(agent)) continue;
                    await api.addAgent(shown.threadId, agent);
                    if (isShown()) joined.current.add(agent);
                }
            } catch (e) {
                if (isShown()) update(c => withRefused(c, joined.current));
                throw e;
            }
        },
        [current, update]
    );

    return { joined, join };
}
