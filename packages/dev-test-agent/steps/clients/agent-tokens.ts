// The vault where an administrator stores the fixed token of each agent that requires one.

export class AgentTokens {
    private readonly url: string;
    private readonly adminToken: string;

    constructor(url: string, adminToken: string) {
        this.url = url;
        this.adminToken = adminToken;
    }

    async store(agent: string, token: string): Promise<void> {
        const response = await this.send('POST', agent, JSON.stringify({ token }));
        if (!response.ok) throw new Error(`vault refused the token of ${agent} (${response.status})`);
    }

    /** What is already gone is not an error. */
    async remove(agent: string): Promise<void> {
        const response = await this.send('DELETE', agent);
        if (!response.ok && response.status !== 404) throw new Error(`vault refused to remove the token of ${agent} (${response.status})`);
    }

    private send(method: string, agent: string, body?: string): Promise<Response> {
        return fetch(`${this.url}/v1/agent-tokens/${encodeURIComponent(agent)}`, {
            method,
            headers: { 'x-vault-token': this.adminToken, 'content-type': 'application/json' },
            body
        });
    }
}
