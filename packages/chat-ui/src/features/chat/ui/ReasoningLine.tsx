// What the agent thought, under its message: one line that says whether it still thinks, folded at first, which opens to
// the text. Whether it is open is kept by the thread, under the message: the line survives the reply being saved.
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import type { ThreadReasoning } from '../model/thread-messages.ts';
import { Line, type OpenLines } from './ActionLines.tsx';

export function ReasoningLine({ id, reasoning, open, onOpenChange }: { id: string; reasoning: ThreadReasoning } & OpenLines) {
    const { t } = useTranslation();
    const key = `reasoning:${id}`;
    return (
        <div data-testid="reasoning" data-reasoning-state={reasoning.thinking ? 'thinking' : 'thought'}>
            <Line
                label={
                    <span data-testid="reasoning-label" className={cn(reasoning.thinking && 'shimmer')}>
                        {reasoning.thinking ? t('reasoning.thinking') : t('reasoning.thought')}
                    </span>
                }
                open={open.has(key)}
                onOpenChange={next => onOpenChange([key], next)}
            >
                <p data-testid="reasoning-text" className="text-sm whitespace-pre-wrap text-muted-foreground">
                    {reasoning.text}
                </p>
            </Line>
        </div>
    );
}
