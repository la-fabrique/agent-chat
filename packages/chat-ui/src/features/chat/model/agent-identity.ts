// What tells the agents of a conversation apart at a glance: a few characters of the name and a colour.
import type { ConversationAgent } from '../../../shared/api/types.ts';

/** Named after the colours of the theme they are drawn with. */
export const AGENT_COLORS = ['primary', 'warning', 'neutral'] as const;
export type AgentColor = (typeof AGENT_COLORS)[number];

export type AgentIdentity = { initials: string; color: AgentColor };

/** "Demo" and "Demo 2" must not both read "D": a name of several words keeps the start of its first and last ones. */
function initialsOf(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    const first = words[0] ?? '';
    const last = words.length > 1 ? (words.at(-1) ?? '') : '';
    return (last ? first.charAt(0) + last.charAt(0) : first.slice(0, 2)).toUpperCase();
}

/**
 * The colour follows the order the agents joined, not the name: two agents of a conversation never share one before
 * the palette runs out, and an agent keeps its colour when another one joins.
 */
export function identityOf(agents: ConversationAgent[], agent: string): AgentIdentity {
    const index = Math.max(
        agents.findIndex(a => a.agent === agent),
        0
    );
    return { initials: initialsOf(agents[index]?.name ?? ''), color: AGENT_COLORS[index % AGENT_COLORS.length] ?? AGENT_COLORS[0] };
}
