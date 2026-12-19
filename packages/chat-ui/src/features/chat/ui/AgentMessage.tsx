// The agent's reply in the thread: its text, formatted, then what the agent said if the reply failed. A reply being
// written shows an indicator. Below a finished reply: copy its text, and ask again for the last one, even when it
// failed before any text or ended on an action. Below a question of the agent: its choices, or Marie's answer. The
// actions it runs, and what it thinks, take a block of their own, which shows only them. A block that follows another of the agent's goes
// on from it, without the agent's avatar, which bears its initials and its colour. In a conversation with several
// agents, each reply starts with the name of the agent that wrote it, and can be stopped on its own while several are
// written.
import { MessagePrimitive, type TextMessagePartComponent } from '@assistant-ui/react';
import { cn } from 'cn';
import { ErrorAlert } from 'core-ui/Feedback';
import { Button } from 'core-ui/primitives/button';
import { CheckIcon, CopyIcon, LoaderCircleIcon, RefreshCwIcon, SquareIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Markdown } from '../../../shared/ui/Markdown.tsx';
import type { ThreadItem } from '../model/thread-messages.ts';
import { ActionLines, type OpenLines } from './ActionLines.tsx';
import { AgentAvatar, agentTextClass } from './AgentAvatar.tsx';
import { QuestionChoices } from './QuestionChoices.tsx';
import { ReasoningLine } from './ReasoningLine.tsx';

type Reply = Extract<ThreadItem, { role: 'assistant' }>;

const ReplyText: TextMessagePartComponent = ({ text }) => (
    <div className="flex flex-col gap-2" data-testid="reply">
        <Markdown text={text} />
    </div>
);

const PARTS = { Text: ReplyText };

/** `stop`: the agent's name and what stops its reply, while several replies are written. */
function Writing({ stop }: { stop?: { name: string; onStop: () => void } }) {
    const { t } = useTranslation();
    return (
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground" data-testid="reply-writing" role="status">
            <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
            {t('response.writing')}
            {stop && (
                <Button variant="ghost" size="icon-sm" aria-label={t('composer.stopAgent', { name: stop.name })} onClick={stop.onStop}>
                    <SquareIcon className="fill-current" />
                </Button>
            )}
        </span>
    );
}

function ResponseActions({ text, onRegenerate }: { text: string; onRegenerate?: () => void }) {
    const { t } = useTranslation();
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };
    return (
        <div className="flex gap-1" data-testid="response-actions">
            {text && (
                <Button variant="ghost" size="icon-sm" aria-label={t('response.copy')} title={t('response.copyShort')} onClick={() => void copy()}>
                    {copied ? <CheckIcon /> : <CopyIcon />}
                </Button>
            )}
            {onRegenerate && (
                <Button variant="ghost" size="icon-sm" aria-label={t('response.regenerate')} title={t('response.regenerateShort')} onClick={onRegenerate}>
                    <RefreshCwIcon />
                </Button>
            )}
        </div>
    );
}

/**
 * The agent's reply; `agentName` is given when the reply says who wrote it, `onRegenerate` to the end of an agent's
 * reply to the last message, once it is finished, `onStop` while it can be stopped on its own.
 */
export function AgentMessage({
    reply,
    continued,
    agentName,
    lines,
    onStop,
    onRegenerate,
    onAnswer
}: {
    reply: Reply | undefined;
    continued: boolean;
    agentName?: string;
    lines: OpenLines;
    onStop?: () => void;
    onRegenerate?: () => void;
    onAnswer?: (questionId: string, choice: string) => void;
}) {
    return (
        <MessagePrimitive.Root
            className={cn('group/message flex gap-3', continued && '-mt-3')}
            data-testid="agent-message"
            data-agent={reply?.agent}
            data-running={reply?.running}
        >
            {reply ? <AgentAvatar identity={reply.identity} className={cn(continued && 'invisible')} /> : <span className="size-8 shrink-0" />}
            {/* items-start sizes each block to its content: without a cap, a long code line would widen the reply
                past the column and scroll the whole thread horizontally. */}
            <div className="flex min-w-0 flex-1 flex-col items-start gap-2 *:max-w-full">
                {agentName && !continued && (
                    <span className={cn('text-sm font-semibold', reply && agentTextClass(reply.identity))} data-testid="reply-agent">
                        {agentName}
                    </span>
                )}
                {reply?.actions || reply?.reasoning ? (
                    <>
                        {reply.actions && <ActionLines actions={reply.actions} {...lines} />}
                        {reply.reasoning && <ReasoningLine id={reply.id} reasoning={reply.reasoning} {...lines} />}
                        {reply.failure && <ErrorAlert data-testid="reply-failure">{reply.failure}</ErrorAlert>}
                        {onRegenerate && <ResponseActions text="" onRegenerate={onRegenerate} />}
                    </>
                ) : (
                    <Reply reply={reply} stop={onStop && { name: reply?.agentName ?? '', onStop }} onRegenerate={onRegenerate} onAnswer={onAnswer} />
                )}
            </div>
        </MessagePrimitive.Root>
    );
}

function Reply({
    reply,
    stop,
    onRegenerate,
    onAnswer
}: {
    reply: Reply | undefined;
    stop?: { name: string; onStop: () => void };
    onRegenerate?: () => void;
    onAnswer?: (questionId: string, choice: string) => void;
}) {
    return (
        <>
            <MessagePrimitive.Parts components={PARTS} />
            {reply?.running && <Writing stop={stop} />}
            {reply?.failure && <ErrorAlert data-testid="reply-failure">{reply.failure}</ErrorAlert>}
            {reply?.question && <QuestionChoices question={reply.question} onAnswer={onAnswer && (choice => onAnswer(reply.id, choice))} />}
            {reply && !reply.running && !reply.question && (reply.text || onRegenerate) && (
                // Shown on hover, except below the last reply, as in assistant chats.
                <div className={onRegenerate ? undefined : 'opacity-0 group-focus-within/message:opacity-100 group-hover/message:opacity-100'}>
                    <ResponseActions text={reply.text} onRegenerate={onRegenerate} />
                </div>
            )}
        </>
    );
}
