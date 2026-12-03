// Choice of the agent of a new conversation, above the composer: the agents the chat offers, and the description of
// the one Marie chooses.
import { ErrorAlert, Loading } from 'core-ui/Feedback';
import { NativeSelect, NativeSelectOption } from 'core-ui/primitives/native-select';
import { useTranslation } from 'react-i18next';
import type { AgentChoice } from '../../../shared/api/types.ts';
import type { SelectedAgent } from '../model/useAgent.ts';

function AgentDescription({ agent }: { agent: SelectedAgent }) {
    return (
        <div className="flex flex-col gap-1.5" data-testid="agent-card" data-agent={agent.agent}>
            <h2 className="sr-only" data-testid="agent-name">
                {agent.name}
            </h2>
            {agent.description && (
                <p className="text-sm text-muted-foreground" data-testid="agent-description">
                    {agent.description}
                </p>
            )}
        </div>
    );
}

export function AgentPicker(props: { choices?: AgentChoice[]; listError?: string; agent?: SelectedAgent; onChoose: (agent: string) => void }) {
    const { t } = useTranslation();
    const { choices, listError, agent, onChoose } = props;
    return (
        <section aria-label={t('agent.label')} className="flex flex-col gap-3">
            {listError && (
                <ErrorAlert data-testid="agent-list-error">
                    <span>{listError}</span>
                </ErrorAlert>
            )}
            {!listError && !choices && <Loading>{t('agent.loading')}</Loading>}
            {choices?.length === 0 && (
                <p className="text-center text-sm text-muted-foreground" data-testid="no-agent">
                    {t('agent.none')}
                </p>
            )}
            {choices && choices.length > 0 && (
                <NativeSelect
                    className="w-full max-w-xs bg-background"
                    aria-label={t('agent.label')}
                    value={agent?.agent ?? ''}
                    onChange={e => onChoose(e.target.value)}
                >
                    <NativeSelectOption value="" disabled>
                        {t('agent.choose')}
                    </NativeSelectOption>
                    {choices.map(choice => (
                        <NativeSelectOption key={choice.agent} value={choice.agent} data-agent={choice.agent}>
                            {choice.name}
                        </NativeSelectOption>
                    ))}
                </NativeSelect>
            )}
            {agent && <AgentDescription agent={agent} />}
        </section>
    );
}
