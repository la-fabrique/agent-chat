// Opened by a click on the name of an agent in the message box: who the agent is, and a button that takes it out of the
// message. With the keyboard, erasing a letter of the name takes it out as well.
import { Button } from 'core-ui/primitives/button';
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from 'core-ui/primitives/popover';
import { Trash2Icon } from 'lucide-react';
import type { ReactElement, RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { AgentIdentity } from '../model/agent-identity.ts';
import { AgentAvatar } from './AgentAvatar.tsx';

type MentionCardProps = {
    name: string;
    /** Unknown once the agent is no longer offered. */
    description?: string;
    identity: AgentIdentity;
    onRemove: () => void;
    box: RefObject<HTMLTextAreaElement | null>;
    /** The name as the message shows it. */
    children: ReactElement;
};

export function MentionCard({ name, description, identity, onRemove, box, children }: MentionCardProps) {
    const { t } = useTranslation();
    return (
        <Popover>
            <PopoverTrigger
                render={children}
                nativeButton={false}
                className="pointer-events-auto cursor-pointer"
                // Drawn over the message box, which alone is reached with the keyboard.
                tabIndex={-1}
            />
            <PopoverContent side="top" align="start" className="flex-row items-start" finalFocus={box} data-testid="mention-card">
                <AgentAvatar identity={identity} />
                <PopoverHeader className="min-w-0 flex-1">
                    <PopoverTitle>{name}</PopoverTitle>
                    {description && <PopoverDescription>{description}</PopoverDescription>}
                </PopoverHeader>
                <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('composer.removeAgent', { name })}
                    title={t('composer.removeAgent', { name })}
                    onClick={onRemove}
                >
                    <Trash2Icon />
                </Button>
            </PopoverContent>
        </Popover>
    );
}
