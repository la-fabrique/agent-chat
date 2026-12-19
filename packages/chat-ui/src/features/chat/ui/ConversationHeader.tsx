// Header of the shown conversation, on the right of the top bar: a discreet reminder of its agents, the agents Marie
// can add to it, and the menu of the conversation (rename it, archive it, or unarchive it if it is archived).
import { NativeSelect, NativeSelectOption } from 'core-ui/primitives/native-select';
import { BotIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { AgentChoice, ConversationAgent } from '../../../shared/api/types.ts';
import { ConversationMenu } from '../../../shared/ui/ConversationMenu.tsx';

/** The agents offered to Marie that the conversation does not hold yet; choosing one adds it. */
function AddAgent({ choices, onAdd }: { choices: AgentChoice[]; onAdd: (agent: AgentChoice) => void }) {
    const { t } = useTranslation();
    const add = (name: string) => {
        const choice = choices.find(c => c.agent === name);
        if (choice) onAdd(choice);
    };
    return (
        // Always on its first option: choosing an agent adds it, and the list offers the others again.
        <NativeSelect size="sm" aria-label={t('agent.add')} value="" onChange={e => add(e.target.value)}>
            <NativeSelectOption value="" disabled>
                {t('agent.add')}
            </NativeSelectOption>
            {choices.map(choice => (
                <NativeSelectOption key={choice.agent} value={choice.agent}>
                    {choice.name}
                </NativeSelectOption>
            ))}
        </NativeSelect>
    );
}

export function ConversationHeader(props: {
    agents: ConversationAgent[];
    /** Agents Marie can still add; none while the conversation cannot take one. */
    addable: AgentChoice[];
    onAddAgent: (agent: AgentChoice) => void;
    title: string;
    archived: boolean;
    /** False while the conversation does not exist on the API side (before the first message) or is loading. */
    canEdit: boolean;
    onRename: (title: string) => void;
    onArchive: () => void;
    onUnarchive: () => void;
}) {
    const { t } = useTranslation();
    const { agents, addable, onAddAgent, title, archived, canEdit, onRename, onArchive, onUnarchive } = props;
    return (
        <>
            {agents.length > 0 && (
                <ul className="flex items-center gap-3 text-sm text-muted-foreground" aria-label={t('agent.held')}>
                    {agents.map(({ agent, name }) => (
                        <li key={agent} className="flex items-center gap-1.5" data-testid="conversation-agent" data-agent={agent}>
                            <BotIcon className="size-4" aria-hidden />
                            {name}
                        </li>
                    ))}
                    {archived && <li className="text-xs">{t('chat.archived')}</li>}
                </ul>
            )}
            {addable.length > 0 && <AddAgent choices={addable} onAdd={onAddAgent} />}
            {canEdit && (
                <ConversationMenu
                    label={t('conversationMenu')}
                    title={title}
                    archived={archived}
                    onRename={onRename}
                    onArchive={onArchive}
                    onUnarchive={onUnarchive}
                />
            )}
        </>
    );
}
