// The agent the scenarios talk to: told how to behave on its next runs, then asked what it received.

/**
 * How the agent replies: in full, slowly enough to be stopped or left, with an error, cut off without a word, or by
 * asking the person a question through the chat's tool before it goes on, or asking, writing on slowly, then failing once
 * it has the answer. The `act` behaviours run the agent's own tools (leave balance, team calendar, leave policy) first;
 * the `link` behaviours write a web address in the reply. The `think` behaviours reason before they refuse, in full or
 * slowly; `think-unreadably` keeps its reasoning encrypted, then replies in full. `days-left` gives the leave balance.
 */
export type Behaviour =
    | 'reply'
    | 'days-left'
    | 'slow'
    | 'fail'
    | 'cut'
    | 'ask'
    | 'ask-then-write'
    | 'act'
    | 'act-slowly'
    | 'act-no-result'
    | 'act-in-message'
    | 'act-fail'
    | 'act-three'
    | 'act-write-act'
    | 'act-then-ask'
    | 'act-twice-slowly'
    | 'think'
    | 'think-slowly'
    | 'think-unreadably'
    | 'link'
    | 'unsafe-link';

/** The question the agent asks when it behaves as `ask`. */
export type Question = { question: string; choices: string[] };

/** The texts the agent writes, piece by piece, when it replies in full or slowly. */
export const FULL_REPLY = 'Yes, all is well.';
export const SLOW_REPLY = `Let me check${'.'.repeat(20)}`;
/** What the agent writes when it behaves as `days-left`. */
export const DAYS_LEFT_REPLY = 'You have 12 days left';
/** What the agent writes once it has the person's answer. */
export const AFTER_ANSWER = 'Done.';
/** What the agent writes after its question when it behaves as `ask-then-write`. */
export const AFTER_QUESTION = `I will book it once you confirm${'.'.repeat(20)}`;

/** The page the agent points to when it behaves as `link`, and the text of the link it writes as `unsafe-link`. */
export const LEAVE_POLICY_ADDRESS = 'https://intranet.example.com/hr/leave-policy';
export const UNSAFE_LINK_TEXT = 'the leave policy';

/** What the agent writes after its actions when it behaves as `act`. */
export const AFTER_ACTIONS = 'You have 12 days left.';

/** What the agent thinks, then writes, when it behaves as `think`. */
export const REASONING = 'Marie has 12 days left; three weeks is 15 days.';
export const AFTER_REASONING = 'No, you have 12 days left.';

/** A part of a message: text, or a file with its bytes in base64 and its name. */
export type ReceivedPart = { type: string; text?: string; source?: { type: string; value: string; mimeType?: string }; metadata?: { name?: string } };
/** `name`: the author the chat names for the message. */
export type ReceivedMessage = {
    id: string;
    role: string;
    name?: string;
    content?: string | ReceivedPart[];
    toolCalls?: { id: string }[];
    toolCallId?: string;
};

/** The chat names a file the agent already read instead of sending it again. */
const FILE_MENTION = /^\[Attached file: (.+) \(.+\)\]$/;

/** The turns the agent did not take part in, which the chat quotes before the message, one JSON object per line. */
const QUOTED_TURNS = /^\[Earlier turns of this conversation[^\n]*\]\n([\s\S]*?)\n\[End of the earlier turns\](?:\n\n)?/;

export type QuotedTurn = { author: string; text: string };

/** The text of the message as the agent received it, quoted turns included, without its files. */
function receivedText(message: ReceivedMessage | undefined): string | undefined {
    const content = message?.content;
    if (!Array.isArray(content)) return content;
    return content.flatMap(part => (part.type === 'text' && part.text !== undefined && !FILE_MENTION.test(part.text) ? [part.text] : [])).join('');
}

/** What the person wrote in the message, without its files nor the turns quoted before it. */
export function textOf(message: ReceivedMessage | undefined): string | undefined {
    return receivedText(message)?.replace(QUOTED_TURNS, '');
}

/** The turns quoted in the message, each with its author, in the order they were said. */
export function quotedTurnsOf(message: ReceivedMessage | undefined): QuotedTurn[] {
    const lines = QUOTED_TURNS.exec(receivedText(message) ?? '')?.[1];
    return lines ? lines.split('\n').map(line => JSON.parse(line) as QuotedTurn) : [];
}

/** Everything the agent read of the conversation, in order: the turns quoted to it and its own messages. */
export function saidTo(messages: ReceivedMessage[]): string[] {
    return messages.flatMap(m => [...quotedTurnsOf(m).map(turn => turn.text), textOf(m) ?? '']);
}

/** The files of the message the agent got with their bytes, by name. */
export function filesOf(message: ReceivedMessage | undefined): { name: string; data: Buffer }[] {
    const content = message?.content;
    if (!Array.isArray(content)) return [];
    return content.flatMap(part => (part.source?.type === 'data' ? [{ name: part.metadata?.name ?? '', data: Buffer.from(part.source.value, 'base64') }] : []));
}

/** The files of the message the agent got by their name only. */
export function mentionedFilesOf(message: ReceivedMessage | undefined): string[] {
    const content = message?.content;
    if (!Array.isArray(content)) return [];
    return content.flatMap(part => (part.type === 'text' ? (FILE_MENTION.exec(part.text ?? '')?.slice(1, 2) ?? []) : []));
}
export type AgentRun = {
    threadId: string;
    messages: ReceivedMessage[];
    tools: { name: string }[];
    outcome: 'replying' | 'finished' | 'stopped' | 'failed' | 'cut';
    /** The person's token the chat sent beside the run, when the agent needs to know who writes. */
    personToken?: string;
};

export class AgentMock {
    private readonly url: string;

    constructor(url: string) {
        this.url = url;
    }

    /** Also forgets the runs received so far. With a token, a run that does not present it is refused. */
    async behave(agent: string, behaviour: Behaviour, token?: string, question?: Question): Promise<void> {
        const response = await fetch(`${this.url}/agents/${agent}`, {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ scenario: behaviour, token, question })
        });
        if (!response.ok) throw new Error(`agent mock refused ${behaviour} for ${agent} (${response.status})`);
    }

    async runs(agent: string): Promise<AgentRun[]> {
        const response = await fetch(`${this.url}/agents/${agent}/runs`);
        if (!response.ok) throw new Error(`agent mock has no runs for ${agent} (${response.status})`);
        return ((await response.json()) as { runs: AgentRun[] }).runs;
    }
}
