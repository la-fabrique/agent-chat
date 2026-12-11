import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { type AgentDeployment, type DeclaredAgent, offeredAgents, refOf } from '../src/agent-catalog/domain/catalog.ts';
import { AgentRegistryCatalog, createAgentCatalog } from '../src/agent-catalog/index.ts';

// Trimmed answers of the agent registry (GET /v0/agents and GET /v0/deployments), captured from the registry build.
const agent = (name: string, spec: Record<string, unknown>, annotations?: Record<string, string>) => ({
    apiVersion: 'ar.dev/v1alpha1',
    kind: 'Agent',
    metadata: { name, tag: 'v1', ...(annotations ? { annotations } : {}) },
    spec: { ...spec, source: { protocol: 'AGUI', endpoints: [{ protocol: 'AGUI', port: 8080, path: `/agents/${name}/ag-ui` }] } },
    status: {}
});
const deployment = (name: string, ready: boolean, url?: string) => ({
    apiVersion: 'ar.dev/v1alpha1',
    kind: 'Deployment',
    metadata: { name },
    spec: { targetRef: { kind: 'Agent', name, tag: 'v1' }, runtimeRef: { kind: 'Runtime', name: 'external' } },
    status: {
        conditions: [{ type: 'Ready', status: ready ? 'True' : 'False', reason: ready ? 'External' : 'MissingHost' }],
        ...(url ? { runtime: { endpoint: url, endpoints: [{ protocol: 'AGUI', url }] } } : {})
    }
});
const AGENTS = [
    agent(
        'payroll',
        { title: 'Payroll', description: 'Answers questions about your pay' },
        {
            'la-fabrique.github.io/auth': 'static',
            'la-fabrique.github.io/person-audience': 'payroll-api',
            'la-fabrique.github.io/opening-message': ' Greet the user. '
        }
    ),
    agent('leave', {}),
    agent('expenses', { description: 'Files your expenses' })
];
const DEPLOYMENTS = [deployment('leave', true, 'http://dev-agent-mock:8080/agents/leave/ag-ui'), deployment('expenses', false)];
const PAYROLL = deployment('payroll', true, 'http://dev-agent-mock:8080/agents/payroll/ag-ui');

describe('agent catalog read from the agent registry API', () => {
    let registry: Server;
    let status = 200;
    let registryUrl: URL;
    let presented: string | undefined;

    before(async () => {
        // The deployments come in two pages, to follow nextCursor.
        const pages: Record<string, unknown> = {
            '/v0/agents': { items: AGENTS },
            '/v0/deployments': { items: DEPLOYMENTS, nextCursor: 'page-2' },
            '/v0/deployments?cursor=page-2': { items: [PAYROLL] }
        };
        registry = createServer((request, response) => {
            presented = request.headers.authorization;
            const page = pages[request.url ?? ''];
            response.writeHead(page && status === 200 ? 200 : status === 200 ? 404 : status, { 'content-type': 'application/json' });
            response.end(JSON.stringify(page && status === 200 ? page : { title: 'no' }));
        });
        await new Promise<void>(resolve => registry.listen(0, '127.0.0.1', resolve));
        registryUrl = new URL(`http://127.0.0.1:${(registry.address() as AddressInfo).port}`);
    });
    after(() => registry.close());

    it('offers the declared agents whose deployment is ready, with their address, authentication, person audience and opening message', async () => {
        status = 200;
        const agents = await new AgentRegistryCatalog(registryUrl).list('registry-token');
        assert.deepEqual(
            agents.map(a => ({ ...a, agUiUrl: a.agUiUrl.href })),
            [
                { agent: 'leave', name: 'leave', description: '', agUiUrl: 'http://dev-agent-mock:8080/agents/leave/ag-ui', auth: { mode: 'none' } },
                {
                    agent: 'payroll',
                    name: 'Payroll',
                    description: 'Answers questions about your pay',
                    agUiUrl: 'http://dev-agent-mock:8080/agents/payroll/ag-ui',
                    auth: { mode: 'static' },
                    personAudience: 'payroll-api',
                    openingMessage: 'Greet the user.'
                }
            ]
        );
    });

    it('reports the catalog unavailable when the registry does not answer the list', async () => {
        status = 503;
        await assert.rejects(new AgentRegistryCatalog(registryUrl).list('registry-token'), { code: 'catalog_unavailable' });
    });

    it("reads the registry with the token given on the person's behalf", async () => {
        status = 200;
        await new AgentRegistryCatalog(registryUrl).list('registry-token');
        assert.equal(presented, 'Bearer registry-token');
    });

    it('refuses an agent that is not, or no longer, in the catalog', async () => {
        status = 200;
        const catalog = createAgentCatalog({ source: new AgentRegistryCatalog(registryUrl), registryToken: async token => `${token}-for-registry` });
        assert.equal((await catalog.find('marie-token', 'leave')).agent, 'leave');
        assert.equal(presented, 'Bearer marie-token-for-registry');
        await assert.rejects(catalog.find('marie-token', 'expenses'), { code: 'agent_not_offered' });
    });
});

describe('agents offered', () => {
    const declared = (name: string, tag?: string, speaksAgUi = true): DeclaredAgent => ({
        ref: refOf(undefined, name, tag),
        title: '',
        description: '',
        speaksAgUi,
        auth: { mode: 'none' }
    });
    const deployed = (name: string, tag?: string): AgentDeployment => ({
        target: refOf(undefined, name, tag),
        ready: true,
        agUiUrl: new URL(`http://${name}:8080/ag-ui`)
    });
    const names = (agents: { agent: string }[]) => agents.map(a => a.agent);

    it('offers the tag the deployment targets, the latest one when it names none', () => {
        assert.deepEqual(names(offeredAgents([declared('leave', 'v1')], [deployed('leave', 'v1')])), ['leave']);
        assert.deepEqual(names(offeredAgents([declared('leave')], [deployed('leave', 'latest')])), ['leave']);
        assert.deepEqual(names(offeredAgents([declared('leave', 'v1')], [deployed('leave')])), []);
    });

    it('does not offer an agent without an AG-UI endpoint', () => {
        assert.deepEqual(names(offeredAgents([declared('leave', 'v1', false)], [deployed('leave', 'v1')])), []);
    });

    it('does not offer a ready deployment that gives no AG-UI address', () => {
        assert.deepEqual(names(offeredAgents([declared('leave')], [{ ...deployed('leave'), agUiUrl: undefined }])), []);
    });

    it('offers an agent once, even with several deployments', () => {
        assert.deepEqual(names(offeredAgents([declared('leave', 'v1'), declared('leave', 'v2')], [deployed('leave', 'v1'), deployed('leave', 'v2')])), [
            'leave'
        ]);
    });
});
