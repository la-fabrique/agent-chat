// Thread of the conversation and the composer, shown by assistant-ui on the chat's own runtime (useChatRuntime). An
// empty conversation centres its welcome and the composer; from the first message, the thread fills the column and
// the composer stays at the bottom. The welcome stays above a greeting of the agent until Marie writes. While a reply
// is written that keeps the message from leaving, the send button becomes "Stop"; each agent writes its own reply. The thread follows the reply as it is written, unless Marie scrolled up
// to read back: a button then brings her to the latest message. Files dropped anywhere on the conversation join the message being written.
// Where Marie's computer recognises her language, a microphone sits beside the send button.
import { AssistantRuntimeProvider, ComposerPrimitive, MessagePrimitive, ThreadPrimitive } from '@assistant-ui/react';
import { cn } from 'cn';
import { ErrorAlert } from 'core-ui/Feedback';
import { Button } from 'core-ui/primitives/button';
import { ArrowDownIcon } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConversationAgent, StoredFile } from '../../../shared/api/types.ts';
import { type Conversation, canAskAgain } from '../model/conversation.ts';
import { fileAdapter } from '../model/files.ts';
import { mentionOf } from '../model/named-agents.ts';
import { type ThreadItem, threadItemsOf } from '../model/thread-messages.ts';
import { useCarriedNames } from '../model/useCarriedNames.ts';
import { type ChatRuntimeOptions, useChatRuntime } from '../model/useChatRuntime.ts';
import { useDictation } from '../model/useDictation.ts';
import { useFileOpener } from '../model/useFileOpener.ts';
import type { OpenLines } from './ActionLines.tsx';
import { AgentMessage } from './AgentMessage.tsx';
import { Composer } from './Composer.tsx';
import { MessageFiles } from './FileTiles.tsx';
import { MentionedText } from './MentionedText.tsx';
import type { Recipients } from './MentionList.tsx';

/**
 * Marie's message and the files she attached; `to`: the agents it named, said when the conversation holds several;
 * `onOpen` absent while the chat has not kept the files yet.
 */
type UserMessageProps = { agents: ConversationAgent[]; files?: StoredFile[]; to?: ConversationAgent[]; onOpen?: (file: StoredFile) => void };

function UserMessage({ agents, files, to, onOpen }: UserMessageProps) {
    const { t } = useTranslation();
    const recipients = to?.map(({ agent }) => agent) ?? [];
    return (
        <MessagePrimitive.Root className="flex flex-col items-end gap-2" data-testid="user-message">
            {files && <MessageFiles files={files} onOpen={onOpen} />}
            <MessagePrimitive.If hasContent>
                <div className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl bg-muted px-4 py-2 text-foreground" data-testid="user-text">
                    <MessagePrimitive.Parts>
                        {({ part }) => (part.type === 'text' ? <MentionedText text={part.text} agents={agents} recipients={recipients} /> : null)}
                    </MessagePrimitive.Parts>
                </div>
            </MessagePrimitive.If>
            {to && to.length > 0 && (
                <p className="text-xs text-muted-foreground" data-testid="message-to">
                    {t('composer.to')} {to.map(({ name }) => mentionOf(name)).join(' ')}
                </p>
            )}
        </MessagePrimitive.Root>
    );
}

type Reply = Extract<ThreadItem, { role: 'assistant' }>;

/** A reply with what Marie can do with it: each gesture goes to the agent that wrote it. */
function ThreadReply(props: {
    reply: Reply | undefined;
    continued: boolean;
    /** The conversation holds several agents: each reply says which one wrote it. */
    named: boolean;
    lines: OpenLines;
    onStop?: (agent: string) => void;
    onRegenerate: (agent: string) => ((agent: string) => void) | undefined;
    onAnswer: (agent: string) => ((agent: string, questionId: string, choice: string) => void) | undefined;
}) {
    const { reply, continued, named, lines } = props;
    const agent = reply?.agent ?? '';
    const onStop = reply?.running ? props.onStop : undefined;
    const onRegenerate = reply?.last ? props.onRegenerate(agent) : undefined;
    const onAnswer = props.onAnswer(agent);
    return (
        <AgentMessage
            reply={reply}
            continued={continued}
            agentName={named ? reply?.agentName : undefined}
            lines={lines}
            onStop={onStop && (() => onStop(agent))}
            onRegenerate={onRegenerate && (() => onRegenerate(agent))}
            onAnswer={onAnswer && ((questionId, choice) => onAnswer(agent, questionId, choice))}
        />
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

/** Inside the runtime, whose message box it fills. */
function CarriedNames({ conversation, awaiting, writing }: Pick<ChatThreadProps, 'conversation' | 'awaiting' | 'writing'>) {
    useCarriedNames(conversation, awaiting, writing);
    return null;
}

export type ChatThreadProps = Omit<ChatRuntimeOptions, 'items' | 'streaming'> & {
    conversation: Conversation;
    /** Agents whose reply is being written. */
    writing: string[];
    /** Marie's messages whose replies have not all ended. */
    awaiting: string[];
    recipients: Recipients;
    /** Welcome of a new conversation, above the composer, or above the agent's greeting; nothing once Marie wrote. */
    welcome: ReactNode;
    /** What follows the thread (errors), above the composer. */
    notices: ReactNode;
    /** Stops the agent's reply, or every reply being written; absent when none can be stopped. */
    onStop?: (agent?: string) => void;
    /** Asks the agent again for its reply to the last message; absent while the conversation loads. */
    onRegenerate?: (agent: string) => void;
    /** Answers a question of the agent; absent while the conversation loads. */
    onAnswer?: (agent: string, questionId: string, choice: string) => void;
};

export function ChatThread({ conversation, writing, awaiting, recipients, welcome, notices, onStop, onRegenerate, onAnswer, ...options }: ChatThreadProps) {
    const { t } = useTranslation();
    const items = useMemo(() => threadItemsOf(conversation, writing), [conversation, writing]);
    const streaming = writing.length > 0;
    const hasAgent = recipients.agents.length > 0;
    const [refused, setRefused] = useState<string>();
    const attachments = useMemo(() => fileAdapter(setRefused), []);
    const dictation = useDictation(conversation.threadId);
    const runtime = useChatRuntime(
        { ...options, streaming: streaming && !options.canSend, items, dictation: dictation.offer === 'none' ? undefined : dictation.adapter },
        attachments
    );
    const opener = useFileOpener(conversation.id);
    const sent = useMemo(() => new Map(items.flatMap(item => (item.role === 'user' ? [[item.id, item] as const] : []))), [items]);
    // The files of a message Marie just sent open once the chat kept them, when the reply ends.
    const canOpen = !!conversation.id && !streaming;
    const replies = useMemo(() => new Map(items.flatMap(item => (item.role === 'assistant' ? [[item.id, item] as const] : []))), [items]);
    const continued = useMemo(
        () =>
            new Set(
                items
                    .filter((item, i) => {
                        const previous = items[i - 1];
                        return item.role === 'assistant' && previous?.role === 'assistant' && previous.agent === item.agent;
                    })
                    .map(item => item.id)
            ),
        [items]
    );
    const free = (agent: string) => !writing.includes(agent);
    const several = conversation.agents.length > 1;
    const empty = items.length === 0;
    const lines = useOpenLines(empty);
    return (
        <AssistantRuntimeProvider runtime={runtime}>
            <CarriedNames conversation={conversation} awaiting={awaiting} writing={writing} />
            <ThreadPrimitive.Root className="flex min-h-0 flex-1 flex-col">
                <ComposerPrimitive.AttachmentDropzone
                    disabled={!hasAgent}
                    className={cn('group/drop relative flex min-h-0 flex-1 flex-col', empty && 'justify-center')}
                    data-testid="dropzone"
                >
                    <ThreadPrimitive.Viewport className={cn('flex flex-col overflow-y-auto', !empty && 'flex-1')} aria-label={t('chat.thread')}>
                        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
                            {welcome}
                            <ThreadPrimitive.Messages>
                                {({ message }) =>
                                    message.role === 'user' ? (
                                        <UserMessage
                                            agents={conversation.agents}
                                            files={sent.get(message.id)?.files}
                                            to={several ? sent.get(message.id)?.to : undefined}
                                            onOpen={canOpen ? file => void opener.open(file) : undefined}
                                        />
                                    ) : (
                                        <ThreadReply
                                            reply={replies.get(message.id)}
                                            continued={continued.has(message.id)}
                                            named={several}
                                            lines={lines}
                                            onStop={writing.length > 1 ? onStop : undefined}
                                            onRegenerate={agent => (free(agent) && canAskAgain(conversation, agent) ? onRegenerate : undefined)}
                                            onAnswer={agent => (free(agent) ? onAnswer : undefined)}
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
                        <Composer
                            recipients={recipients}
                            sendable={options.canSend}
                            dictation={dictation}
                            onStop={onStop && (() => onStop())}
                            refused={refused}
                        />
                    </div>
                    <div className="pointer-events-none absolute inset-2 hidden items-center justify-center rounded-2xl border-2 border-dashed border-primary bg-background/80 text-sm font-medium group-data-[dragging]/drop:flex">
                        {t('files.drop')}
                    </div>
                </ComposerPrimitive.AttachmentDropzone>
            </ThreadPrimitive.Root>
        </AssistantRuntimeProvider>
    );
}
