// Agents offered to Marie: the list read at opening, and the one she chooses in it for her next conversation. An agent
// is required: the one the link names, else the last one chosen (kept by the browser) if still offered, else the first.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../shared/api/client.ts';
import type { AgentChoice } from '../../../shared/api/types.ts';

export type SelectedAgent = AgentChoice;

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

const LAST_AGENT_KEY = 'chat.lastAgent';

function preselected(choices: AgentChoice[]): AgentChoice | undefined {
    const wanted = [new URLSearchParams(window.location.search).get('agent'), localStorage.getItem(LAST_AGENT_KEY)];
    return wanted.flatMap(name => choices.filter(c => c.agent === name))[0] ?? choices[0];
}

export function useAgent() {
    const [choices, setChoices] = useState<AgentChoice[]>();
    const [listError, setListError] = useState<string>();
    const [agent, setAgent] = useState<SelectedAgent>();

    useEffect(() => {
        let cancelled = false;
        void api.agents().then(
            list => {
                if (cancelled) return;
                setChoices(list);
                setAgent(current => current ?? preselected(list));
            },
            e => !cancelled && setListError(messageOf(e))
        );
        return () => {
            cancelled = true;
        };
    }, []);

    const choose = useCallback(
        (chosen: string) => {
            const selected = choices?.find(c => c.agent === chosen);
            if (!selected) return;
            setAgent(selected);
            localStorage.setItem(LAST_AGENT_KEY, selected.agent);
        },
        [choices]
    );

    return { choices, listError, agent, choose };
}
