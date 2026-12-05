// Below the agent's question: the choices while it waits for Marie, then her answer. A question she left for a new
// message shows that it was not answered.
import { Button } from 'core-ui/primitives/button';
import { useTranslation } from 'react-i18next';
import type { ThreadQuestion } from '../model/thread-messages.ts';

export function QuestionChoices({ question, onAnswer }: { question: ThreadQuestion; onAnswer?: (choice: string) => void }) {
    const { t } = useTranslation();
    if (question.answer !== undefined) {
        return (
            <p className="text-sm text-muted-foreground" data-testid="question-answer">
                {t('question.answered', { answer: question.answer })}
            </p>
        );
    }
    if (!question.waiting) {
        return (
            <p className="text-sm text-muted-foreground" data-testid="question-closed">
                {t('question.notAnswered')}
            </p>
        );
    }
    return (
        <fieldset className="flex flex-wrap gap-2" aria-label={t('question.choices')} data-testid="question-choices">
            {question.choices.map(choice => (
                <Button key={choice} size="sm" variant="outline" disabled={!onAnswer} onClick={() => onAnswer?.(choice)}>
                    {choice}
                </Button>
            ))}
        </fieldset>
    );
}
