// Text of a message of Marie's, where the name of each agent it goes to stands out in the colour of that agent.
import { cn } from 'cn';
import { Fragment, type ReactElement, type ReactNode } from 'react';
import type { ConversationAgent } from '../../../shared/api/types.ts';
import { type AgentIdentity, identityOf } from '../model/agent-identity.ts';
import { piecesOf } from '../model/named-agents.ts';
import { agentMentionClass } from './AgentAvatar.tsx';

type MentionedTextProps = {
    text: string;
    agents: ConversationAgent[];
    /** The agents of the conversation the message goes to; the name of another one stays plain text. */
    recipients: string[];
    /** What a name is shown in, the name alone by default. */
    mention?: (agent: ConversationAgent, identity: AgentIdentity, name: ReactElement) => ReactNode;
};

export function MentionedText({ text, agents, recipients, mention = (_agent, _identity, name) => name }: MentionedTextProps) {
    return piecesOf(text, agents).map(({ start, text: piece, agent }) => {
        if (!agent || !recipients.includes(agent.agent)) return piece;
        const identity = identityOf(agents, agent.agent);
        return (
            <Fragment key={start}>
                {mention(
                    agent,
                    identity,
                    // Neither padding nor weight: over the message box, each letter must stay where the box has it.
                    <span className={cn('rounded-sm', agentMentionClass(identity))} data-testid="mention" data-agent={agent.agent}>
                        {piece}
                    </span>
                )}
            </Fragment>
        );
    });
}
