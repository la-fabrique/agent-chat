// The face of an agent wherever the conversation shows it: its initials on its colour. The name beside it still says
// who it is: the colour only helps to find it again.
import { cn } from 'cn';
import { Avatar, AvatarFallback } from 'core-ui/primitives/avatar';
import type { AgentColor, AgentIdentity } from '../model/agent-identity.ts';

// Tones of the theme distinct from each other and readable in both light and dark. Whole class names: Tailwind only keeps
// the ones it reads as written.
const SURFACE: Record<AgentColor, string> = {
    primary: 'bg-accent text-accent-foreground',
    warning: 'bg-warning-soft text-warning',
    neutral: 'bg-secondary text-secondary-foreground'
};

const TEXT: Record<AgentColor, string> = {
    primary: 'text-primary-text',
    warning: 'text-warning',
    neutral: 'text-foreground'
};

export const agentTextClass = (identity: AgentIdentity) => TEXT[identity.color];

// The neutral surface would vanish on the bubble of a message, which has the same tone.
const MENTION: Record<AgentColor, string> = { ...SURFACE, neutral: 'bg-foreground/15 text-foreground' };

export const agentMentionClass = (identity: AgentIdentity) => MENTION[identity.color];

export function AgentAvatar({ identity, size, className }: { identity: AgentIdentity; size?: 'default' | 'sm'; className?: string }) {
    return (
        <Avatar size={size} className={className} aria-hidden>
            <AvatarFallback className={cn('font-medium', size === 'sm' ? 'text-[0.625rem]' : 'text-xs', SURFACE[identity.color])}>
                {identity.initials}
            </AvatarFallback>
        </Avatar>
    );
}
