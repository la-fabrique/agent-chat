// Thread of the conversation and the composer, shown by assistant-ui on the chat's own runtime (useChatRuntime). An
// empty conversation centres its welcome and the composer; from the first message, the thread fills the column and
// the composer stays at the bottom. The welcome stays above a greeting of the agent until Marie writes. While a reply
// is written, the send button becomes "Stop". The thread follows the reply as it is written, unless Marie scrolled up
// to read back: a button then brings her to the latest message. Files dropped anywhere on the conversation join the message being written.
// Where Marie's computer recognises her language, a microphone sits beside the send button.
import { AssistantRuntimeProvider, ComposerPrimitive, MessagePrimitive, ThreadPrimitive } from '@assistant-ui/react';
import { cn } from 'cn';
import { ErrorAlert } from 'core-ui/Feedback';
import { Button } from 'core-ui/primitives/button';
import { ArrowDownIcon } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StoredFile } from '../../../shared/api/types.ts';
import type { Conversation } from '../model/conversation.ts';
import { fileAdapter } from '../model/files.ts';
import { threadItemsOf } from '../model/thread-messages.ts';
import { type ChatRuntimeOptions, useChatRuntime } from '../model/useChatRuntime.ts';
import { useDictation } from '../model/useDictation.ts';
import { useFileOpener } from '../model/useFileOpener.ts';
import type { OpenLines } from './ActionLines.tsx';
import { AgentMessage } from './AgentMessage.tsx';
import { Composer } from './Composer.tsx';
import { MessageFiles } from './FileTiles.tsx';

/** Marie's message and the files she attached; `onOpen` absent while the chat has not kept them yet. */
function UserMessage({ files, onOpen }: { files?: StoredFile[]; onOpen?: (file: StoredFile) => void }) {
    return (
        <MessagePrimitive.Root className="flex flex-col items-end gap-2" data-testid="user-message">
            {files && <MessageFiles files={files} onOpen={onOpen} />}
            <MessagePrimitive.If hasContent>
                <div className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl bg-muted px-4 py-2 text-foreground" data-testid="user-text">
                    <MessagePrimitive.Parts />
                </div>
            </MessagePrimitive.If>
        </MessagePrimitive.Root>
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
    const [refused, setRefused] = useState<string>();
    const attachments = useMemo(() => fileAdapter(setRefused), []);
    const dictation = useDictation(conversation.threadId);
    const runtime = useChatRuntime({ ...options, items, dictation: dictation.offer === 'none' ? undefined : dictation.adapter }, attachments);
    const opener = useFileOpener(conversation.id);
    const files = useMemo(() => new Map(items.flatMap(item => (item.role === 'user' && item.files ? [[item.id, item.files] as const] : []))), [items]);
    // The files of a message Marie just sent open once the chat kept them, when the reply ends.
    const canOpen = !!conversation.id && !options.streaming;
    const replies = useMemo(() => new Map(items.flatMap(item => (item.role === 'assistant' ? [[item.id, item] as const] : []))), [items]);
    const continued = useMemo(
        () => new Set(items.filter((item, i) => item.role === 'assistant' && items[i - 1]?.role === 'assistant').map(item => item.id)),
        [items]
    );
    const empty = items.length === 0;
    const lines = useOpenLines(empty);
    return (
        <AssistantRuntimeProvider runtime={runtime}>
            <ThreadPrimitive.Root className="flex min-h-0 flex-1 flex-col">
                <ComposerPrimitive.AttachmentDropzone
                    disabled={!agentName}
                    className={cn('group/drop relative flex min-h-0 flex-1 flex-col', empty && 'justify-center')}
                    data-testid="dropzone"
                >
                    <ThreadPrimitive.Viewport className={cn('flex flex-col overflow-y-auto', !empty && 'flex-1')} aria-label={t('chat.thread')}>
                        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
                            {welcome}
                            <ThreadPrimitive.Messages>
                                {({ message }) =>
                                    message.role === 'user' ? (
                                        <UserMessage files={files.get(message.id)} onOpen={canOpen ? file => void opener.open(file) : undefined} />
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
                    <div className="relative mx-auto flex w-full max-w-3xl justify-center">
                        <ThreadPrimitive.ScrollToBottom
                            render={
                                <Button
                                    aria-label={t('chat.latest')}
                                    title={t('chat.latest')}
                                    size="icon"
                                    variant="outline"
                                    className="absolute bottom-2 rounded-full shadow-sm disabled:hidden"
                                />
                            }
                        >
                            <ArrowDownIcon />
                        </ThreadPrimitive.ScrollToBottom>
                    </div>
                    <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 pb-4">
                        {notices}
                        {opener.error && <ErrorAlert data-testid="file-error">{opener.error}</ErrorAlert>}
                        <Composer agentName={agentName} streaming={options.streaming} dictation={dictation} onStop={onStop} refused={refused} />
                    </div>
                    <div className="pointer-events-none absolute inset-2 hidden items-center justify-center rounded-2xl border-2 border-dashed border-primary bg-background/80 text-sm font-medium group-data-[dragging]/drop:flex">
                        {t('files.drop')}
                    </div>
                </ComposerPrimitive.AttachmentDropzone>
            </ThreadPrimitive.Root>
        </AssistantRuntimeProvider>
    );
}
