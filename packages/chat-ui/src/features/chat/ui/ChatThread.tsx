// Thread of the conversation and the composer, shown by assistant-ui on the chat's own runtime (useChatRuntime). An
// empty conversation centres its welcome and the composer; from the first message, the thread fills the column and
// the composer stays at the bottom. The welcome stays above a greeting of the agent until Marie writes. While a reply
// is written, the send button becomes "Stop". Where Marie's computer recognises her language, a microphone sits beside
// the send button.
import { AssistantRuntimeProvider, ComposerPrimitive, MessagePrimitive, ThreadPrimitive } from '@assistant-ui/react';
import { cn } from 'cn';
import { Button } from 'core-ui/primitives/button';
import { ArrowUpIcon, SquareIcon } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Conversation } from '../model/conversation.ts';
import { threadItemsOf } from '../model/thread-messages.ts';
import { type ChatRuntimeOptions, useChatRuntime } from '../model/useChatRuntime.ts';
import { type Dictation, useDictation } from '../model/useDictation.ts';
import type { OpenLines } from './ActionLines.tsx';
import { AgentMessage } from './AgentMessage.tsx';
import { DictationControls, DictationNotices } from './Dictation.tsx';

function UserMessage() {
    return (
        <MessagePrimitive.Root className="flex justify-end" data-testid="user-message">
            <div className="max-w-[80%] whitespace-pre-wrap rounded-2xl bg-muted px-4 py-2 text-foreground">
                <MessagePrimitive.Parts />
            </div>
        </MessagePrimitive.Root>
    );
}

/** Composer: `onStop` is only given while a reply Marie can stop is written. */
function Composer({ agentName, streaming, dictation, onStop }: { agentName?: string; streaming: boolean; dictation: Dictation; onStop?: () => void }) {
    const { t } = useTranslation();
    return (
        <div className="flex flex-col gap-1.5">
            <DictationNotices dictation={dictation} />
            <ComposerPrimitive.Root className="flex items-end gap-2 rounded-2xl border bg-card p-2 shadow-sm focus-within:ring-1 focus-within:ring-ring has-disabled:opacity-60">
                <ComposerPrimitive.Input
                    className="max-h-[40svh] min-h-10 flex-1 resize-none bg-transparent px-2 py-2 outline-none"
                    placeholder={agentName ? t('composer.writeTo', { name: agentName }) : t('composer.chooseAgent')}
                    aria-label={t('composer.message')}
                    // Without an agent nothing can be sent: the composer is closed rather than keeping a text that will not leave.
                    disabled={!agentName}
                    submitMode="enter"
                />
                <DictationControls dictation={dictation} disabled={!agentName} />
                {onStop && (
                    <Button
                        aria-label={t('composer.stop')}
                        title={t('composer.stop')}
                        size="icon"
                        variant="secondary"
                        className="rounded-full"
                        onClick={onStop}
                    >
                        <SquareIcon className="fill-current" />
                    </Button>
                )}
                {!(streaming && onStop) && (
                    <ComposerPrimitive.Send render={<Button aria-label={t('composer.send')} title={t('composer.send')} size="icon" className="rounded-full" />}>
                        <ArrowUpIcon />
                    </ComposerPrimitive.Send>
                )}
            </ComposerPrimitive.Root>
            <p className="text-center text-xs text-muted-foreground">{t('composer.hint')}</p>
        </div>
    );
}

const NONE_OPEN: ReadonlySet<string> = new Set();

/**
 * The action lines Marie opened in the conversation shown. The thread empties whenever another conversation is shown,
 * or this one reopened: it then starts folded.
 */
function useOpenLines(empty: boolean): OpenLines {
    const [open, setOpen] = useState(NONE_OPEN);
    useEffect(() => {
        if (empty) setOpen(NONE_OPEN);
    }, [empty]);
    const onOpenChange = useCallback(
        (keys: string[], opened: boolean) =>
            setOpen(previous => {
                const next = new Set(previous);
                for (const key of keys) opened ? next.add(key) : next.delete(key);
                return next;
            }),
        []
    );
    return { open, onOpenChange };
}

export type ChatThreadProps = Omit<ChatRuntimeOptions, 'items'> & {
    conversation: Conversation;
    agentName?: string;
    /** Welcome of a new conversation, above the composer, or above the agent's greeting; nothing once Marie wrote. */
    welcome: ReactNode;
    /** What follows the thread (errors), above the composer. */
    notices: ReactNode;
    onStop?: () => void;
    /** Asks again for the last reply; absent when it cannot be. */
    onRegenerate?: () => void;
    /** Answers a question of the agent; absent when no answer can be sent. */
    onAnswer?: (questionId: string, choice: string) => void;
};

export function ChatThread({ conversation, agentName, welcome, notices, onStop, onRegenerate, onAnswer, ...options }: ChatThreadProps) {
    const { t } = useTranslation();
    const items = useMemo(() => threadItemsOf(conversation, options.streaming), [conversation, options.streaming]);
    const dictation = useDictation(conversation.threadId);
    const runtime = useChatRuntime({ ...options, items, dictation: dictation.offer === 'none' ? undefined : dictation.adapter });
    const replies = useMemo(() => new Map(items.flatMap(item => (item.role === 'assistant' ? [[item.id, item] as const] : []))), [items]);
    const continued = useMemo(
        () => new Set(items.filter((item, i) => item.role === 'assistant' && items[i - 1]?.role === 'assistant').map(item => item.id)),
        [items]
    );
    const empty = items.length === 0;
    const lines = useOpenLines(empty);
    return (
        <AssistantRuntimeProvider runtime={runtime}>
            <ThreadPrimitive.Root className={cn('flex min-h-0 flex-1 flex-col', empty && 'justify-center')}>
                <ThreadPrimitive.Viewport className={cn('flex flex-col overflow-y-auto', !empty && 'flex-1')} aria-label={t('chat.thread')}>
                    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
                        {welcome}
                        <ThreadPrimitive.Messages>
                            {({ message }) =>
                                message.role === 'user' ? (
                                    <UserMessage />
                                ) : (
                                    <AgentMessage
                                        reply={replies.get(message.id)}
                                        continued={continued.has(message.id)}
                                        lines={lines}
                                        onRegenerate={replies.get(message.id)?.last ? onRegenerate : undefined}
                                        onAnswer={onAnswer}
                                    />
                                )
                            }
                        </ThreadPrimitive.Messages>
                    </div>
                </ThreadPrimitive.Viewport>
                <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 pb-4">
                    {notices}
                    <Composer agentName={agentName} streaming={options.streaming} dictation={dictation} onStop={onStop} />
                </div>
            </ThreadPrimitive.Root>
        </AssistantRuntimeProvider>
    );
}
