// The agents the conversation holds, in the header: the first ones by name, then how many more.
import { Tooltip, TooltipContent, TooltipTrigger } from 'core-ui/primitives/tooltip';
import { useTranslation } from 'react-i18next';
import type { ConversationAgent } from '../../../shared/api/types.ts';
import { identityOf } from '../model/agent-identity.ts';
import { AgentAvatar } from './AgentAvatar.tsx';

const MAX_SHOWN = 3;
const CHIP = 'flex h-7 items-center rounded-full bg-secondary text-sm text-secondary-foreground';

export function ConversationAgents({ agents }: { agents: ConversationAgent[] }) {
    const { t } = useTranslation();
    const others = agents.slice(MAX_SHOWN).map(({ name }) => name);
    if (!agents.length) return null;
    return (
        <ul className="flex items-center gap-1" aria-label={t('agent.held')}>
            {agents.slice(0, MAX_SHOWN).map(({ agent, name }) => (
                <li key={agent} className={`${CHIP} gap-1.5 p-0.5 md:pr-2.5`} title={name}>
                    <AgentAvatar identity={identityOf(agents, agent)} size="sm" />
                    {/* On a narrow screen the initials alone leave room for the title. */}
                    <span className="max-w-32 truncate max-md:sr-only" data-testid="conversation-agent" data-agent={agent}>
                        {name}
                    </span>
                </li>
            ))}
            {others.length > 0 && (
                <li>
                    <Tooltip>
                        <TooltipTrigger
                            className={`${CHIP} px-2`}
                            aria-label={t('agent.others', { count: others.length, names: others.join(', ') })}
                            data-testid="other-agents"
                        >
                            +{others.length}
                        </TooltipTrigger>
                        <TooltipContent>{others.join(', ')}</TooltipContent>
                    </Tooltip>
                </li>
            )}
        </ul>
    );
}
