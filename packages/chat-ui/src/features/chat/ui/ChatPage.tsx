// Chat screen: the conversation shown (new, or reopened by its address /conversations/:id), with in the top bar its
// title, its agents, the agents she can add and its menu (rename, archive); errors show without losing the
// conversation. A new conversation welcomes Marie with the choice of its first agent, greets her when the agent speaks
// first, and enters her list from the first reply to her first message. With several agents, her message goes to the
// ones she names: the ones her last message named, until she changes them. The shell's sidebar ("New
// conversation" button and list of conversations) is composed by the app, which also shows it on the conversations page.
import { ErrorAlert } from 'core-ui/Feedback';
import { Button } from 'core-ui/primitives/button';
import { type ComponentType, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import type { AgentChoice, ConversationSummary, OutgoingFile } from '../../../shared/api/types.ts';
import { useSessionEnded } from '../../../shared/model/session.tsx';
import { useConversationActions } from '../../../shared/model/useConversationActions.ts';
import { type Conversation, hasWritten, lastQuestion } from '../model/conversation.ts';
import { useAgent } from '../model/useAgent.ts';
import { type Unsent, useConversation } from '../model/useConversation.ts';
import { AgentPicker } from './AgentPicker.tsx';
import { ChatThread } from './ChatThread.tsx';
import { ConversationHeader } from './ConversationHeader.tsx';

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

/**
 * The agents the next message names. A single agent is always named; among several, the ones Marie picked, else the
 * ones her last message named, else all of them. An agent still writing cannot be named.
 */
function useNamedAgents(conversation: Conversation, writing: string[]) {
    const [picked, setPicked] = useState<{ threadId: string; agents: string[] }>();
    const held = conversation.agents.map(a => a.agent);
    const several = held.length > 1;
    const chosen = picked?.threadId === conversation.threadId ? picked.agents : (lastQuestion(conversation)?.to ?? held);
    const named = several ? held.filter(agent => chosen.includes(agent) && !writing.includes(agent)) : held;
    const toggle = (agent: string) => {
        const agents = named.includes(agent) ? named.filter(a => a !== agent) : [...named, agent];
        setPicked({ threadId: conversation.threadId, agents });
    };
    /** An agent Marie just added is named: she added it to ask it. */
    const name = (agent: string) => setPicked({ threadId: conversation.threadId, agents: [...named, agent] });
    return { named, toggle, name };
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
    const sessionEnded = useSessionEnded();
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
    const recipients = useNamedAgents(conversation, chat.writing);
    const several = conversation.agents.length > 1;
    const addable = useMemo(
        () => (conversation.agents.length && !chat.loading ? (agents.choices ?? []).filter(c => !conversation.agents.some(a => a.agent === c.agent)) : []),
        [agents.choices, conversation.agents, chat.loading]
    );

    // The address names the conversation shown: another one is reopened from what the chat keeps.
    useEffect(() => {
        if (conversationId === shownId.current) return;
        if (!conversationId) {
            reset();
            setArchived(false);
            return;
        }
        void reopen(conversationId).then(summary => summary && setArchived(summary.archived));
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
        setArchived(false);
        return chat.send(recipients.named, text, files);
    };

    const addAgent = async (agent: AgentChoice) => {
        recipients.name(agent.agent);
        await chat.addAgent(agent);
    };

    // Answering in an archived conversation puts it back in the list, as writing does.
    const answer = (agentId: string, questionId: string, choice: string) => {
        setArchived(false);
        return chat.answer(agentId, questionId, choice);
    };

    const stoppable = chat.writing.length > 0 && !!conversation.id;
    // The only agent of a conversation must have finished its reply; among several, Marie writes to the others.
    // Once the session has ended, the message stays in its box, where she can copy it.
    const canSend = !sessionEnded && conversation.agents.length > 0 && !chat.loading && (several || !chat.streaming);
    // Refused, a new reply or an answer would leave the conversation changed on screen only.
    const canAskAgain = !sessionEnded && !chat.loading;
    const error = chat.error ?? actions.error;

    const header = (
        <ConversationHeader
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
            {error && <ChatError message={error} unsent={chat.unsent} onResend={u => void chat.send(u.to, u.text)} />}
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
                    writing={chat.writing}
                    canSend={canSend}
                    recipients={{
                        agents: conversation.agents,
                        named: recipients.named,
                        busy: chat.writing,
                        onToggle: recipients.toggle,
                        addable,
                        onAdd: agent => void addAgent(agent)
                    }}
                    welcome={welcome}
                    notices={notices}
                    onSend={send}
                    onStop={stoppable ? agent => void chat.stop(agent) : undefined}
                    onRegenerate={canAskAgain ? agent => void chat.regenerate(agent) : undefined}
                    onAnswer={canAskAgain ? (agent, questionId, choice) => void answer(agent, questionId, choice) : undefined}
                />
            </section>
        </Shell>
    );
}
