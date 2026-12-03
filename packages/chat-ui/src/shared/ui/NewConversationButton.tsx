// "New conversation" button, in the sidebar and at the top of the conversations page: it leads to the welcome of a
// new conversation, with the choice of the agent.
import { cn } from 'cn';
import { Button } from 'core-ui/primitives/button';
import { SquarePenIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function NewConversationButton({ onClick, className }: { onClick: () => void; className?: string }) {
    const { t } = useTranslation();
    return (
        <Button variant="outline" className={cn('justify-start', className)} onClick={onClick}>
            <SquarePenIcon />
            {t('newConversation')}
        </Button>
    );
}
