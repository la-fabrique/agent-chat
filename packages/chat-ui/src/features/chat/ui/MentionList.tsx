// List opened by typing @ in the message box: the agents of the conversation when it holds several, then the other ones
// Marie can write to, which join it with her message. An agent still writing its reply shows without being a choice:
// neither the keyboard nor a click reaches it.
import { ComposerPrimitive, useAuiState } from '@assistant-ui/react';
import { cn } from 'cn';
import { LoaderCircleIcon } from 'lucide-react';
import { type ComponentProps, type RefObject, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { AgentChoice, ConversationAgent } from '../../../shared/api/types.ts';
import { type AgentIdentity, identityOf } from '../model/agent-identity.ts';
import { type Mentionable, mentionOf, mentionsFor, mentionTyped, namedElsewhere, SIGN, signBefore } from '../model/named-agents.ts';
import { AgentAvatar } from './AgentAvatar.tsx';

/**
 * Whom a message can be for: `agents` the conversation holds or Marie chose, `busy` the ones still writing a reply,
 * which cannot be named; `addable` the agents Marie can still add, none while the conversation cannot take one;
 * `offered` all the agents offered to her, with what each does.
 */
export type Recipients = Mentionable & { offered: AgentChoice[]; onAdd: (agent: AgentChoice) => void };

type PopoverProps = ComponentProps<typeof ComposerPrimitive.TriggerPopover>;
type Formatter = NonNullable<ComponentProps<typeof ComposerPrimitive.TriggerPopover.Directive>['formatter']>;

const ROW = 'flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left';

// The name stays in the message as Marie would have typed it: the agents read it.
const asTyped: Formatter = { serialize: item => mentionOf(item.label), parse: text => [{ kind: 'text', text }] };

/** assistant-ui leaves the cursor at the end of the message: put back after the name, wherever Marie typed the @. */
function keepCursorAfter(name: string, box: HTMLTextAreaElement | null): void {
    if (!box) return;
    // The box still holds what Marie typed: the name replaces it at the next render, followed by a space.
    const typedAt = signBefore(box.selectionStart, box.value);
    const cursor = typedAt + mentionOf(name).length + 1;
    requestAnimationFrame(() => box.setSelectionRange(cursor, cursor));
}

function BusyAgent({ agent, name }: ConversationAgent) {
    const { t } = useTranslation();
    return (
        // biome-ignore lint/a11y/useFocusableInteractive: the message box keeps the focus, and this option cannot be chosen.
        <div role="option" aria-selected={false} aria-disabled className={cn(ROW, 'opacity-50')} data-agent={agent} data-mention="busy">
            <LoaderCircleIcon className="mx-1 size-4 shrink-0 animate-spin" aria-hidden />
            {t('composer.busy', { name })}
        </div>
    );
}

export function MentionList({ agents, busy, addable, onAdd, box }: Recipients & { box: RefObject<HTMLTextAreaElement | null> }) {
    const { t } = useTranslation();
    const several = agents.length > 1;
    const text = useAuiState(s => s.composer.text);
    // One value while the same agents are named, for the list to be kept as Marie types.
    const namedKey = namedElsewhere(text, box.current?.selectionStart ?? text.length, agents).join('\n');
    const named = useMemo(() => namedKey.split('\n'), [namedKey]);
    // Kept while a reply streams: a new adapter would bring the highlight back to the first agent.
    const { adapter, matcher } = useMemo(() => {
        const mentionable = { agents, busy, addable };
        const search = (query: string) => {
            const found = mentionsFor(query, mentionable, named);
            return [
                ...found.free.map(({ agent, name }) => ({ id: agent, type: 'held', label: name })),
                ...found.addable.map(({ agent, name, description }) => ({ id: agent, type: 'addable', label: name, description }))
            ];
        };
        return {
            adapter: { categories: () => [], categoryItems: () => [], search } satisfies PopoverProps['adapter'],
            matcher: (text: string, _char: string, cursor: number) => mentionTyped(text, cursor, mentionable)
        };
    }, [agents, busy, addable, named]);
    return (
        <ComposerPrimitive.TriggerPopover
            char={SIGN}
            adapter={adapter}
            matcher={matcher}
            aria-label={t('agent.name')}
            className="absolute bottom-full left-0 z-50 mb-2 hidden max-h-[40svh] w-80 max-w-full overflow-y-auto rounded-lg bg-popover p-1 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 group-focus-within/composer:block"
            // A click keeps the cursor in the message box: Marie goes on typing after the name.
            onMouseDown={event => event.preventDefault()}
            data-testid="mention-list"
        >
            <ComposerPrimitive.TriggerPopover.Directive
                formatter={asTyped}
                onInserted={item => {
                    keepCursorAfter(item.label, box.current);
                    const chosen = addable.find(({ agent }) => agent === item.id);
                    if (chosen) onAdd(chosen);
                }}
            />
            <ComposerPrimitive.TriggerPopoverItems aria-label={t('agent.name')}>
                {items => {
                    const row = (item: (typeof items)[number], identity: AgentIdentity) => (
                        <ComposerPrimitive.TriggerPopoverItem
                            key={item.id}
                            item={item}
                            index={items.indexOf(item)}
                            className={cn(ROW, 'data-highlighted:bg-accent data-highlighted:text-accent-foreground')}
                            data-agent={item.id}
                            data-mention={item.type}
                        >
                            <AgentAvatar identity={identity} size="sm" />
                            <span className="flex min-w-0 flex-col">
                                <span className="font-medium">{item.label}</span>
                                {item.description && <span className="truncate text-xs text-muted-foreground">{item.description}</span>}
                            </span>
                        </ComposerPrimitive.TriggerPopoverItem>
                    );
                    const others = items.filter(item => item.type === 'addable');
                    return (
                        <>
                            {items.filter(item => item.type === 'held').map(item => row(item, identityOf(agents, item.id)))}
                            {several &&
                                agents
                                    .filter(({ agent }) => busy.includes(agent) && !named.includes(agent))
                                    .map(agent => <BusyAgent key={agent.agent} {...agent} />)}
                            {several && others.length > 0 && (
                                <div className="px-1.5 pt-2 pb-1 text-xs text-muted-foreground" role="presentation">
                                    {t('agent.offered')}
                                </div>
                            )}
                            {/* In the colour the agent takes once chosen. */}
                            {others.map(item => row(item, identityOf([...agents, { agent: item.id, name: item.label }], item.id)))}
                        </>
                    );
                }}
            </ComposerPrimitive.TriggerPopoverItems>
        </ComposerPrimitive.TriggerPopover>
    );
}
