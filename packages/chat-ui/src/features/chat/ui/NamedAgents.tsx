// Whom the message being written is for, above the message box: each agent of the conversation, named or not, and the
// agents Marie can add to it. The only agent of a conversation is always named: it shows without being a choice.
import { cn } from 'cn';
import { Button } from 'core-ui/primitives/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from 'core-ui/primitives/dropdown-menu';
import { CheckIcon, LoaderCircleIcon, PlusIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { AgentChoice, ConversationAgent } from '../../../shared/api/types.ts';
import { identityOf } from '../model/agent-identity.ts';
import { AgentAvatar } from './AgentAvatar.tsx';

/**
 * Whom the message is for: `agents` the conversation holds, `named` the ones the message names, `busy` the ones still
 * writing a reply, which cannot be named; `addable` the agents Marie can still add, none while the conversation
 * cannot take one.
 */
export type Recipients = {
    agents: ConversationAgent[];
    named: string[];
    busy: string[];
    onToggle: (agent: string) => void;
    addable: AgentChoice[];
    onAdd: (agent: AgentChoice) => void;
};

const CHIP = 'gap-1.5 rounded-full pr-2.5 pl-1';

function AgentMention({ agents, agent, children }: { agents: ConversationAgent[]; agent: ConversationAgent; children?: ReactNode }) {
    return (
        <>
            <AgentAvatar identity={identityOf(agents, agent.agent)} size="sm" />
            <span>
                <span aria-hidden>@</span>
                <span data-testid="conversation-agent" data-agent={agent.agent}>
                    {agent.name}
                </span>
            </span>
            {children}
        </>
    );
}

function AddAgent({ choices, onAdd }: { choices: AgentChoice[]; onAdd: (agent: AgentChoice) => void }) {
    const { t } = useTranslation();
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                render={<Button variant="ghost" className="rounded-full text-muted-foreground" />}
                aria-label={t('agent.add')}
                title={t('agent.add')}
            >
                <PlusIcon />
                {t('agent.label')}
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" className="w-72" data-testid="addable-agents">
                {choices.map(choice => (
                    <DropdownMenuItem key={choice.agent} className="flex-col items-start gap-0.5" data-agent={choice.agent} onClick={() => onAdd(choice)}>
                        <span className="font-medium">{choice.name}</span>
                        {choice.description && <span className="text-xs text-muted-foreground">{choice.description}</span>}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

export function NamedAgents({ agents, named, busy, onToggle, addable, onAdd }: Recipients) {
    const { t } = useTranslation();
    const [only] = agents;
    return (
        <div className="flex flex-wrap items-center gap-1.5 px-2 text-sm">
            <fieldset className="flex flex-wrap items-center gap-1.5" data-testid="named-agents">
                <legend className="float-left pr-1.5 text-muted-foreground">{t('composer.to')}</legend>
                {only && agents.length === 1 && (
                    <span className={cn('flex h-8 items-center bg-secondary font-medium text-secondary-foreground', CHIP)}>
                        <AgentMention agents={agents} agent={only} />
                    </span>
                )}
                {agents.length > 1 &&
                    agents.map(agent => {
                        const isNamed = named.includes(agent.agent);
                        const isBusy = busy.includes(agent.agent);
                        return (
                            <Button
                                key={agent.agent}
                                variant={isNamed ? 'secondary' : 'outline'}
                                className={cn(CHIP, !isNamed && 'border-dashed text-muted-foreground')}
                                aria-pressed={isNamed}
                                disabled={isBusy}
                                title={isBusy ? t('composer.busy', { name: agent.name }) : undefined}
                                data-agent={agent.agent}
                                onClick={() => onToggle(agent.agent)}
                            >
                                <AgentMention agents={agents} agent={agent}>
                                    {isBusy ? <LoaderCircleIcon className="animate-spin" aria-hidden /> : isNamed && <CheckIcon aria-hidden />}
                                </AgentMention>
                            </Button>
                        );
                    })}
            </fieldset>
            {addable.length > 0 && <AddAgent choices={addable} onAdd={onAdd} />}
        </div>
    );
}
