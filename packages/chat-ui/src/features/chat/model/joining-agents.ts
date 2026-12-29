// How an agent joins a conversation: Marie chooses it, and it joins with the first message she sends it, or when it
// greets her. Chosen and not written to, it leaves no trace.
import type { ConversationAgent } from '../../../shared/api/types.ts';
import { type Conversation, hasWritten } from './conversation.ts';

/** The agents Marie can name: the ones the conversation holds, then the ones she chose. */
export const nameableAgents = ({ agents, chosen }: Pick<Conversation, 'agents' | 'chosen'>): ConversationAgent[] => [...agents, ...chosen];

export function withChosen(conversation: Conversation, agent: ConversationAgent): Conversation {
    if (nameableAgents(conversation).some(a => a.agent === agent.agent)) return conversation;
    return { ...conversation, chosen: [...conversation.chosen, agent] };
}

/** Chosen and not written to, these agents are offered again as ones to add. */
export function withoutChosen(conversation: Conversation, left: ConversationAgent[]): Conversation {
    return { ...conversation, chosen: conversation.chosen.filter(({ agent }) => !left.some(l => l.agent === agent)) };
}

/** The chosen agents among these join, in the order Marie chose them: each keeps the colour it had. */
export function withJoined(conversation: Conversation, joining: string[]): Conversation {
    const joins = ({ agent }: ConversationAgent) => joining.includes(agent);
    return {
        ...conversation,
        agents: [...conversation.agents, ...conversation.chosen.filter(joins)],
        chosen: conversation.chosen.filter(agent => !joins(agent))
    };
}

/** The agents the chat could not take are only chosen again. */
export function withRefused(conversation: Conversation, taken: ReadonlySet<string>): Conversation {
    const refused = conversation.agents.filter(({ agent }) => !taken.has(agent));
    return { ...conversation, agents: conversation.agents.filter(({ agent }) => taken.has(agent)), chosen: [...refused, ...conversation.chosen] };
}

/** The agent a message that names none goes to: the only one Marie talks with. */
export function agentByDefault(conversation: Conversation): ConversationAgent | undefined {
    const [only, ...others] = hasWritten(conversation) ? conversation.agents : nameableAgents(conversation);
    return others.length ? undefined : only;
}
