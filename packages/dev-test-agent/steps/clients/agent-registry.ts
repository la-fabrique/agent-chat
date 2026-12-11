// Declares and deploys agents in the agent registry, as a publisher would with its declarative manifests. The agents
// run outside the registry (External runtime): a deployment only gives the address where the agent answers. Only a
// holder of the publisher role writes to the registry, and sees every agent.

export type DeclaredAgent = {
    name: string;
    title?: string;
    description?: string;
    /** Host where the deployed agent answers; without it, the deployment is never ready. */
    host?: string;
    /** How the chat authenticates to the agent; without it, the agent is called without a token. */
    auth?: 'static';
    /** Audience of the person's token the agent gets; without it, the agent never learns who writes. */
    personAudience?: string;
    /** The message the chat sends the agent to open a conversation; without it, the agent waits for the person. */
    openingMessage?: string;
    /** The groups the agent is meant for; without them, it is meant for everyone. */
    groups?: string[];
};

const API_VERSION = 'apiVersion: ar.dev/v1alpha1';
const AG_UI_PORT = 8080;

export class AgentRegistry {
    private readonly url: string;
    private readonly publisherToken: () => Promise<string>;

    constructor(url: string, publisherToken: () => Promise<string>) {
        this.url = url;
        this.publisherToken = publisherToken;
    }

    async declare(agent: DeclaredAgent): Promise<void> {
        refuseOn(await this.apply('POST', [runtime(), agentManifest(agent)]));
    }

    /** Declares the agent and deploys it, then waits for the registry to tell whether the deployment is ready. */
    async deploy(agent: DeclaredAgent): Promise<void> {
        refuseOn(await this.apply('POST', [runtime(), agentManifest(agent), deploymentManifest(agent)]));
        await this.untilDeploymentSettled(agent.name);
    }

    async undeploy(name: string): Promise<void> {
        refuseOn(await this.apply('DELETE', [deploymentManifest({ name })]));
    }

    /** Removes the agent and its deployment, if any: what is already gone is not an error. */
    async remove(name: string): Promise<void> {
        const stillThere = (failures: ApplyResult[]) => failures.filter(f => !/not found/i.test(f.error ?? ''));
        refuseOn(stillThere(await this.apply('DELETE', [deploymentManifest({ name })])));
        refuseOn(stillThere(await this.apply('DELETE', [agentManifest({ name })])));
    }

    /** The documents the registry could not apply; a refused request is an error of its own. */
    private async apply(method: 'POST' | 'DELETE', documents: string[]): Promise<ApplyResult[]> {
        const response = await fetch(`${this.url}/v0/apply`, {
            method,
            headers: { 'content-type': 'application/yaml', authorization: `Bearer ${await this.publisherToken()}` },
            body: documents.join('---\n')
        });
        const body = await response.text();
        if (!response.ok) throw new Error(`registry ${method} refused (${response.status}): ${body}`);
        return ((JSON.parse(body) as { results?: ApplyResult[] }).results ?? []).filter(r => r.status === 'failed');
    }

    private async untilDeploymentSettled(name: string): Promise<void> {
        for (let attempt = 0; attempt < 50; attempt++) {
            const response = await fetch(`${this.url}/v0/deployments`, { headers: { authorization: `Bearer ${await this.publisherToken()}` } });
            const { items = [] } = (await response.json()) as { items?: Deployment[] };
            if (items.some(d => d.metadata?.name === name && d.status?.conditions?.some(c => c.type === 'Ready'))) return;
            await new Promise(resolve => setTimeout(resolve, 200));
        }
        throw new Error(`deployment of ${name} never settled`);
    }
}

type ApplyResult = { name?: string; status?: string; error?: string };

function refuseOn(failures: ApplyResult[]): void {
    if (failures.length > 0) throw new Error(`registry refused: ${JSON.stringify(failures)}`);
}

type Deployment = { metadata?: { name?: string }; status?: { conditions?: { type?: string }[] } };

const runtime = () => `${API_VERSION}\nkind: Runtime\nmetadata: {name: external}\nspec: {type: External}\n`;

function agentManifest({ name, title, description, auth, personAudience, openingMessage, groups }: DeclaredAgent): string {
    const annotations = [
        auth ? `"la-fabrique.github.io/auth": ${auth}` : '',
        personAudience ? `"la-fabrique.github.io/person-audience": ${JSON.stringify(personAudience)}` : '',
        groups ? `"la-fabrique.github.io/groups": ${JSON.stringify(groups.join(','))}` : '',
        openingMessage ? `"la-fabrique.github.io/opening-message": ${JSON.stringify(openingMessage)}` : ''
    ].filter(Boolean);
    const metadata = annotations.length > 0 ? `{name: ${name}, tag: v1, annotations: {${annotations.join(', ')}}}` : `{name: ${name}, tag: v1}`;
    const spec = [
        title ? `  title: ${JSON.stringify(title)}` : '',
        description ? `  description: ${JSON.stringify(description)}` : '',
        '  source:',
        '    endpoints:',
        `      - {protocol: AGUI, port: ${AG_UI_PORT}, path: /agents/${name}/ag-ui}`
    ];
    return `${API_VERSION}\nkind: Agent\nmetadata: ${metadata}\nspec:\n${spec.filter(Boolean).join('\n')}\n`;
}

function deploymentManifest({ name, host }: DeclaredAgent): string {
    const config = host ? `{host: ${host}}` : '{}';
    return [
        API_VERSION,
        'kind: Deployment',
        `metadata: {name: ${name}}`,
        'spec:',
        `  targetRef: {kind: Agent, name: ${name}, tag: v1}`,
        '  runtimeRef: {kind: Runtime, name: external}',
        `  runtimeConfig: ${config}`,
        ''
    ].join('\n');
}
