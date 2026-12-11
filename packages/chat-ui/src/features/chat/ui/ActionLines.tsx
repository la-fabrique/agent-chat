// The agent's actions in a row, under its message: one line each, or one line for the run that opens to each of them.
// Folded at first; open, an action shows what the agent sent and what it got back. Whether a line is open is kept by
// the thread, under the agent's call: the line survives the next action joining it and the reply being saved.
import { cn } from 'cn';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from 'core-ui/primitives/collapsible';
import { ChevronRightIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toolLabel } from '../../../shared/model/tool-label.ts';
import type { ThreadAction } from '../model/thread-messages.ts';

export type OpenLines = { open: ReadonlySet<string>; onOpenChange: (keys: string[], open: boolean) => void };

/** A folded line under the agent's message, which opens to what it holds. */
export function Line({
    label,
    open,
    onOpenChange,
    className,
    children
}: {
    label: ReactNode;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    className?: string;
    children: ReactNode;
}) {
    return (
        <Collapsible open={open} onOpenChange={onOpenChange} className="flex flex-col gap-1.5">
            <CollapsibleTrigger className={cn('group/line flex items-center gap-1 text-left text-sm text-muted-foreground hover:text-foreground', className)}>
                <ChevronRightIcon className="size-4 shrink-0 transition-transform group-data-panel-open/line:rotate-90" aria-hidden />
                {label}
            </CollapsibleTrigger>
            <CollapsiblePanel className="flex flex-col gap-1.5 ps-5">{children}</CollapsiblePanel>
        </Collapsible>
    );
}

function Exchanged({ title, value }: { title: string; value: string }) {
    return (
        <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">{title}</span>
            <pre className="max-h-48 overflow-auto rounded-md bg-muted px-2 py-1.5 font-mono text-xs whitespace-pre-wrap break-all">{value}</pre>
        </div>
    );
}

function ActionLine({ action, open, onOpenChange }: { action: ThreadAction } & OpenLines) {
    const { t } = useTranslation();
    const suffix = action.state === 'failed' ? t('action.failed') : action.state === 'interrupted' ? t('action.interrupted') : '';
    const label = (
        <span data-testid="action-label" className={cn(action.state === 'running' && 'shimmer')}>
            {toolLabel(action.tool)}
            {suffix}
        </span>
    );
    return (
        <div data-testid="action" data-action-state={action.state}>
            <Line
                label={label}
                open={open.has(action.key)}
                onOpenChange={next => onOpenChange([action.key], next)}
                className={cn(action.state === 'failed' && 'text-warning')}
            >
                <Exchanged title={t('action.sent')} value={action.input} />
                {action.result !== undefined && <Exchanged title={t('action.result')} value={action.result} />}
            </Line>
        </div>
    );
}

export function ActionLines({ actions, open, onOpenChange }: { actions: ThreadAction[] } & OpenLines) {
    const { t } = useTranslation();
    const [first] = actions;
    if (!first) return null;
    if (actions.length === 1) return <ActionLine action={first} open={open} onOpenChange={onOpenChange} />;
    const run = `run:${first.key}`;
    // An action Marie opened keeps its run open when the next one joins it.
    const runOpen = open.has(run) || actions.some(a => open.has(a.key));
    const running = actions.some(a => a.state === 'running');
    return (
        <div data-testid="action-run">
            <Line
                label={<span className={cn(running && 'shimmer')}>{t('action.ran', { count: actions.length })}</span>}
                open={runOpen}
                onOpenChange={next => onOpenChange(next ? [run] : [run, ...actions.map(a => a.key)], next)}
            >
                {actions.map(action => (
                    <ActionLine key={action.key} action={action} open={open} onOpenChange={onOpenChange} />
                ))}
            </Line>
        </div>
    );
}
