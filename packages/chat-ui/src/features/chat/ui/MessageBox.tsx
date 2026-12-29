// The box Marie types her message in. A text box draws its text in one colour only: its own text is transparent, and the
// same text is drawn over it, letter for letter, with the names of the agents in their colour.
import { ComposerPrimitive, useAui, useAuiState } from '@assistant-ui/react';
import { cn } from 'cn';
import type { ComponentProps, KeyboardEvent, ReactElement, RefObject } from 'react';
import type { ConversationAgent } from '../../../shared/api/types.ts';
import type { AgentIdentity } from '../model/agent-identity.ts';
import { mentionAround, withoutMentions } from '../model/named-agents.ts';
import { MentionCard } from './MentionCard.tsx';
import { MentionedText } from './MentionedText.tsx';
import type { Recipients } from './MentionList.tsx';

const TEXT_LAYOUT = 'col-start-1 row-start-1 px-2 py-2';

// Keeps the height of a last line still empty.
const LINE_END = '\u200b';

type MessageBoxProps = Pick<Recipients, 'agents' | 'busy' | 'offered'> &
    Pick<ComponentProps<'textarea'>, 'placeholder' | 'aria-label' | 'disabled'> & { box: RefObject<HTMLTextAreaElement | null>; submitMode: 'enter' | 'none' };

/** Position, from the cursor, of the character each key erases. */
const ERASED: Record<string, number> = { Backspace: -1, Delete: 0 };

/**
 * Erasing one letter of an agent's name erases the whole name. The name is only selected: the browser then erases it
 * itself, and can undo it.
 */
function selectNameErased(event: KeyboardEvent<HTMLTextAreaElement>, agents: Recipients['agents']): void {
    const box = event.currentTarget;
    const erased = ERASED[event.key];
    if (erased === undefined || event.nativeEvent.isComposing || box.selectionStart !== box.selectionEnd) return;
    const mention = mentionAround(box.selectionStart + erased, box.value, agents);
    if (mention) box.setSelectionRange(mention.start, mention.end);
}

export function MessageBox({ agents, busy, offered, box, ...input }: MessageBoxProps) {
    const aui = useAui();
    const text = useAuiState(s => s.composer.text);
    const free = agents.filter(({ agent }) => !busy.includes(agent)).map(({ agent }) => agent);
    const withCard = ({ agent, name: fullName }: ConversationAgent, identity: AgentIdentity, name: ReactElement) => (
        <MentionCard
            name={fullName}
            description={offered.find(a => a.agent === agent)?.description}
            identity={identity}
            onRemove={() => {
                aui.composer().setText(withoutMentions(text, agent, agents));
                box.current?.focus();
            }}
            box={box}
        >
            {name}
        </MentionCard>
    );
    return (
        // The frame scrolls, not the box: both texts move together.
        <div className="grid max-h-[40svh] min-h-10 min-w-0 flex-1 overflow-y-auto">
            <ComposerPrimitive.Input
                {...input}
                ref={box}
                onKeyDown={event => selectNameErased(event, agents)}
                className={cn(
                    TEXT_LAYOUT,
                    'min-h-full w-full resize-none overflow-hidden bg-transparent text-transparent caret-foreground outline-none placeholder:text-muted-foreground'
                )}
            />
            <div className={cn(TEXT_LAYOUT, 'pointer-events-none min-w-0 whitespace-pre-wrap break-words')} aria-hidden data-testid="message-drawn">
                <MentionedText text={text} agents={agents} recipients={free} mention={withCard} />
                {LINE_END}
            </div>
        </div>
    );
}
