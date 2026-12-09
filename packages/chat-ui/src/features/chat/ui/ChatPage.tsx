// Chat screen: the conversation shown (new, or reopened by its address /conversations/:id), with in the top bar its
// title, its agent and its menu (rename, archive); errors show without losing the conversation. A new conversation
// welcomes Marie with the choice of the agent, greets her when the agent speaks first, and enters her list from the
// first reply to her first message. The shell's sidebar ("New
// conversation" button and list of conversations) is composed by the app, which also shows it on the conversations page.
import { ErrorAlert } from 'core-ui/Feedback';
import { Button } from 'core-ui/primitives/button';
import { type ComponentType, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import type { ConversationSummary, OutgoingFile } from '../../../shared/api/types.ts';
import { useConversationActions } from '../../../shared/model/useConversationActions.ts';
import { canAskAgain, hasWritten } from '../model/conversation.ts';
import { useAgent } from '../model/useAgent.ts';
import { type Unsent, useConversation } from '../model/useConversation.ts';
import { AgentPicker } from './AgentPicker.tsx';
import { ChatThread } from './ChatThread.tsx';
import { type ConversationAgent, ConversationHeader } from './ConversationHeader.tsx';

function ChatError({ message, unsent, onResend }: { message: string; unsent?: Unsent; onResend: (unsent: Unsent) => void }) {
    const { t } = useTranslation();
    return (
        <ErrorAlert data-testid="chat-error">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{message}</span>
                {unsent && (
                    <Button size="sm" variant="outline" onClick={() => onResend(unsent)}>
                        {t('chat.resend')}
                    </Button>
                )}
            </div>
        </ErrorAlert>
    );
}

/** Shell of the app: sidebar, header (title and actions) and content column. */
export type ChatShell = ComponentType<{ title: string; headerEnd: ReactNode; sidebar: ReactNode; children: ReactNode }>;

export function ChatPage(props: {
    shell: ChatShell;
    sidebar: ReactNode;
    /** Last conversation changed from the list (renamed, archived). */
    changed?: ConversationSummary;
    onConversationSaved: () => void;
}) {
    const { shell: Shell, sidebar, changed, onConversationSaved } = props;
    const { t } = useTranslation();
    const { conversationId } = useParams();
    const navigate = useNavigate();
    const agents = useAgent();
    const actions = useConversationActions();
    // Agent of an existing conversation; a new conversation's is the agent chosen.
    const [current, setCurrent] = useState<ConversationAgent>();
    const [archived, setArchived] = useState(false);
    // Conversation listed at its first reply: it takes its address, without being read again.
    const onCreated = useCallback(
        (id: string) => {
            navigate(`/conversations/${encodeURIComponent(id)}`, { replace: true });
            onConversationSaved();
        },
        [navigate, onConversationSaved]
    );
    const chat = useConversation({ onCreated, onSaved: onConversationSaved });
    const { conversation, reopen, reset, retitle, start } = chat;
    const shownId = useRef(conversation.id);
    shownId.current = conversation.id;
    // Until Marie writes, she may choose another agent: the greeting of the previous one is left.
    const isNew = !conversationId && !hasWritten(conversation);
    const chosen = agents.agent && { agent: agents.agent.agent, name: agents.agent.name };
    const agent = isNew ? chosen : current;

    // The address names the conversation shown: another one is reopened from what the chat keeps.
    useEffect(() => {
        if (conversationId === shownId.current) return;
        if (!conversationId) {
            reset();
            setArchived(false);
            return;
        }
        void reopen(conversationId).then(summary => {
            if (!summary) return;
            setCurrent({ agent: summary.agent, name: summary.agentName });
            setArchived(summary.archived);
        });
    }, [conversationId, reopen, reset]);

    // A new conversation starts with the agent chosen, which may greet Marie first.
    const chosenAgent = agents.agent;
    useEffect(() => {
        if (!conversationId && chosenAgent) void start(chosenAgent);
    }, [conversationId, chosenAgent, start]);

    // Renamed from the list, the conversation shown follows its title; archived from the list, it is left.
    useEffect(() => {
        if (!changed || changed.id !== shownId.current) return;
        retitle(changed.title);
        if (changed.archived && !archived) navigate('/');
        else setArchived(changed.archived);
    }, [changed, retitle, navigate, archived]);

    const startNew = () => navigate('/');

    const rename = async (title: string) => {
        const updated = conversation.id && (await actions.rename(conversation.id, title));
        if (!updated) return;
        retitle(updated.title);
        onConversationSaved();
    };

    const archive = async () => {
        if (!conversation.id || !(await actions.setArchived(conversation.id, true))) return;
        onConversationSaved();
        startNew();
    };

    const unarchive = async () => {
        if (!conversation.id || !(await actions.setArchived(conversation.id, false))) return;
        setArchived(false);
        onConversationSaved();
    };

    // Writing in an archived conversation puts it back in the list (the API does it when the reply starts).
    const send = (text: string, files: OutgoingFile[]) => {
        if (!agent) return Promise.resolve();
        if (isNew) setCurrent(agent);
        setArchived(false);
        return chat.send(agent.agent, text, files);
    };

    // Answering in an archived conversation puts it back in the list, as writing does.
    const answer = (agentId: string, questionId: string, choice: string) => {
        setArchived(false);
        return chat.answer(agentId, questionId, choice);
    };

    const stoppable = chat.streaming && !!conversation.id;
    const regenerable = !chat.streaming && !chat.loading && !!agent && canAskAgain(conversation);
    const error = chat.error ?? actions.error;

    const header = (
        <ConversationHeader
            agent={agent}
            title={conversation.title ?? ''}
            archived={archived}
            canEdit={!!conversation.listed && !chat.loading}
            onRename={title => void rename(title)}
            onArchive={() => void archive()}
            onUnarchive={() => void unarchive()}
        />
    );

    const welcome = isNew ? (
        <div className="flex flex-col gap-6" data-testid="welcome">
            <h1 className="text-center text-2xl font-semibold">{t('chat.welcome')}</h1>
            <AgentPicker choices={agents.choices} listError={agents.listError} agent={agents.agent} onChoose={agents.choose} />
        </div>
    ) : (
        !chat.loading && conversation.messages.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{t('chat.noExchange')}</p>
    );

    const notices = (
        <>
            {chat.loading && <p className="text-center text-sm text-muted-foreground">{t('chat.loadingHistory')}</p>}
            {error && <ChatError message={error} unsent={chat.unsent} onResend={u => void chat.send(u.agent, u.text)} />}
        </>
    );

    return (
        <Shell title={conversation.title ?? t('newConversation')} headerEnd={header} sidebar={sidebar}>
            <section
                aria-label={t('chat.exchanges')}
                className="flex min-h-0 flex-1 flex-col"
                data-conversation-id={conversation.id}
                data-streaming={chat.streaming}
            >
                <ChatThread
                    conversation={conversation}
                    streaming={chat.streaming}
                    canSend={!!agent && !chat.loading && !chat.streaming}
                    agentName={agent?.name}
                    welcome={welcome}
                    notices={notices}
                    onSend={send}
                    onStop={stoppable ? () => void chat.stop() : undefined}
                    onRegenerate={regenerable && agent ? () => void chat.regenerate(agent.agent) : undefined}
                    onAnswer={agent && !chat.loading && !chat.streaming ? (questionId, choice) => void answer(agent.agent, questionId, choice) : undefined}
                />
            </section>
        </Shell>
    );
}
