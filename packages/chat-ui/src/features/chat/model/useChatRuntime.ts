// assistant-ui runtime of the chat (ExternalStoreRuntime): the conversation stays in useConversation, on the chat API's
// contract; assistant-ui only shows it and takes what Marie types.
import { useExternalStoreRuntime } from '@assistant-ui/react';
import { type ThreadItem, toThreadMessage, typedText } from './thread-messages.ts';

export type ChatRuntimeOptions = {
    items: ThreadItem[];
    streaming: boolean;
    /** False while no agent is offered or the conversation is loading. */
    canSend: boolean;
    onSend: (text: string) => Promise<void>;
};

export function useChatRuntime({ items, streaming, canSend, onSend }: ChatRuntimeOptions) {
    return useExternalStoreRuntime({
        messages: items,
        convertMessage: toThreadMessage,
        isRunning: streaming,
        isSendDisabled: !canSend,
        onNew: async message => {
            const text = typedText(message.content);
            if (text) await onSend(text);
        }
    });
}
