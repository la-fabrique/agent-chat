// Thread of the conversation and the composer, shown by assistant-ui on the chat's own runtime (useChatRuntime). An
// empty conversation centres its welcome and the composer; from the first message, the thread fills the column and
// the composer stays at the bottom. While a reply is written, the send button becomes "Stop".
import { AssistantRuntimeProvider, ComposerPrimitive, MessagePrimitive, ThreadPrimitive } from '@assistant-ui/react';
import { cn } from 'cn';
import { Button } from 'core-ui/primitives/button';
import { ArrowUpIcon, SquareIcon } from 'lucide-react';
import { type ReactNode, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Conversation } from '../model/conversation.ts';
import { threadItemsOf } from '../model/thread-messages.ts';
import { type ChatRuntimeOptions, useChatRuntime } from '../model/useChatRuntime.ts';
import { AgentMessage } from './AgentMessage.tsx';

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
function Composer({ agentName, streaming, onStop }: { agentName?: string; streaming: boolean; onStop?: () => void }) {
    const { t } = useTranslation();
    return (
        <div className="flex flex-col gap-1.5">
            <ComposerPrimitive.Root className="flex items-end gap-2 rounded-2xl border bg-card p-2 shadow-sm focus-within:ring-1 focus-within:ring-ring has-disabled:opacity-60">
                <ComposerPrimitive.Input
                    className="max-h-[40svh] min-h-10 flex-1 resize-none bg-transparent px-2 py-2 outline-none"
                    placeholder={agentName ? t('composer.writeTo', { name: agentName }) : t('composer.chooseAgent')}
                    aria-label={t('composer.message')}
                    // Without an agent nothing can be sent: the composer is closed rather than keeping a text that will not leave.
                    disabled={!agentName}
                    submitMode="enter"
                />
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

export type ChatThreadProps = Omit<ChatRuntimeOptions, 'items'> & {
    conversation: Conversation;
    agentName?: string;
    /** Welcome of a new conversation, above the composer. */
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
    const runtime = useChatRuntime({ ...options, items });
    const replies = useMemo(() => new Map(items.flatMap(item => (item.role === 'assistant' ? [[item.id, item] as const] : []))), [items]);
    const empty = items.length === 0;
    return (
        <AssistantRuntimeProvider runtime={runtime}>
            <ThreadPrimitive.Root className={cn('flex min-h-0 flex-1 flex-col', empty && 'justify-center')}>
                <ThreadPrimitive.Viewport className={cn('flex flex-col overflow-y-auto', !empty && 'flex-1')} aria-label={t('chat.thread')}>
                    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
                        <ThreadPrimitive.Empty>{welcome}</ThreadPrimitive.Empty>
                        <ThreadPrimitive.Messages>
                            {({ message }) =>
                                message.role === 'user' ? (
                                    <UserMessage />
                                ) : (
                                    <AgentMessage
                                        reply={replies.get(message.id)}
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
                    <Composer agentName={agentName} streaming={options.streaming} onStop={onStop} />
                </div>
            </ThreadPrimitive.Root>
        </AssistantRuntimeProvider>
    );
}
