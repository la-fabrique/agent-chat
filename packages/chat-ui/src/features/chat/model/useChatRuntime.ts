// assistant-ui runtime of the chat (ExternalStoreRuntime): the conversation stays in useConversation, on the chat API's
// contract; assistant-ui only shows it and takes what Marie types.
import { type DictationAdapter, useExternalStoreRuntime } from '@assistant-ui/react';
import { type ThreadItem, toThreadMessage, typedText } from './thread-messages.ts';

export type ChatRuntimeOptions = {
    items: ThreadItem[];
    streaming: boolean;
    /** False while no agent is offered or the conversation is loading. */
    canSend: boolean;
    onSend: (text: string) => Promise<void>;
    /** Puts what Marie dictates in the message box. */
    dictation?: DictationAdapter;
};

export function useChatRuntime({ items, streaming, canSend, onSend, dictation }: ChatRuntimeOptions) {
    return useExternalStoreRuntime({
        messages: items,
        convertMessage: toThreadMessage,
        isRunning: streaming,
        isSendDisabled: !canSend,
        adapters: { dictation },
        onNew: async message => {
            const text = typedText(message.content);
            if (text) await onSend(text);
        }
    });
}
