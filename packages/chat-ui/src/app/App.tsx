// Sign-in (identity provider redirect), signed-in person read from the chat API, then the chat routes. Nothing else is asked of
// the API before the session is established.
import { ErrorAlert, Loading } from 'core-ui/Feedback';
import { Button } from 'core-ui/primitives/button';
import { SidebarGroup } from 'core-ui/primitives/sidebar';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router';
import { ChatPage } from '../features/chat/index.ts';
import { ConversationList, ConversationsPage } from '../features/conversations/index.ts';
import type { ConversationSummary } from '../shared/api/types.ts';
import { login } from '../shared/model/auth.ts';
import { MeContext, useSession } from '../shared/model/session.tsx';
import { NewConversationButton } from '../shared/ui/NewConversationButton.tsx';
import { Layout } from './Layout.tsx';

/**
 * List of the sidebar, read again when a reply, a rename or an archiving changes it; an action done in the list is
 * passed on to the shown screen.
 */
function useConversationList() {
    const [version, setVersion] = useState(0);
    const [changed, setChanged] = useState<ConversationSummary>();
    const refresh = useCallback(() => setVersion(v => v + 1), []);
    const onChanged = useCallback(
        (conversation: ConversationSummary) => {
            setChanged(conversation);
            refresh();
        },
        [refresh]
    );
    return { version, changed, refresh, onChanged };
}

/** Sidebar shared by the screens: the "New conversation" button, then the most recent conversations. */
function Sidebar({ version, onChanged }: { version: number; onChanged: (conversation: ConversationSummary) => void }) {
    const navigate = useNavigate();
    return (
        <>
            <SidebarGroup>
                <NewConversationButton className="w-full" onClick={() => navigate('/')} />
            </SidebarGroup>
            <ConversationList version={version} onChanged={onChanged} />
        </>
    );
}

function ChatScreen() {
    const list = useConversationList();
    return (
        <ChatPage
            shell={Layout}
            sidebar={<Sidebar version={list.version} onChanged={list.onChanged} />}
            changed={list.changed}
            onConversationSaved={list.refresh}
        />
    );
}

/** Page of all conversations: an action done in the page reads the sidebar again, and the other way round. */
function ConversationsScreen() {
    const list = useConversationList();
    return (
        <ConversationsPage
            shell={Layout}
            sidebar={<Sidebar version={list.version} onChanged={list.onChanged} />}
            changed={list.changed}
            onChanged={list.refresh}
        />
    );
}

export function App() {
    const { t } = useTranslation();
    const session = useSession();
    if (session.status === 'loading') return <Loading>{t('session.signingIn')}</Loading>;
    if (session.status === 'error')
        return (
            <div className="mx-auto flex max-w-3xl flex-col items-start gap-4 px-4 py-6">
                <ErrorAlert>{t('session.unavailable', { reason: session.message })}</ErrorAlert>
                <Button variant="outline" type="button" onClick={() => void login()}>
                    {t('session.signInAgain')}
                </Button>
            </div>
        );
    return (
        <MeContext.Provider value={session.me}>
            <BrowserRouter>
                <Routes>
                    <Route path="/" element={<ChatScreen />} />
                    <Route path="/conversations" element={<ConversationsScreen />} />
                    <Route path="/conversations/:conversationId" element={<ChatScreen />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </BrowserRouter>
        </MeContext.Provider>
    );
}
