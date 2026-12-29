import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { createOidcServiceAccount } from '../src/identity/adapters/oidc-service-account.ts';
import { PersonTokenRefused } from '../src/identity/application/ports.ts';

describe("exchange of the person's token at the identity provider", () => {
    type Answer = { status: number; body: string };
    const ACTIVE = { status: 200, body: JSON.stringify({ active: true }) };
    const INACTIVE = { status: 200, body: JSON.stringify({ active: false }) };
    const INVALID_REQUEST = JSON.stringify({ error: 'invalid_request' });
    let answers: Record<string, Answer> = {};
    const provider = createServer((req, res) => {
        const answer = answers[req.url ?? ''] ?? { status: 404, body: '' };
        res.writeHead(answer.status, { 'content-type': 'application/json' }).end(answer.body);
    });
    before(() => new Promise<void>(resolve => provider.listen(0, '127.0.0.1', resolve)));
    after(() => provider.close());

    /** `introspection`: what the provider says of the person's token. */
    const exchange = (status: number, body: string, introspection: Answer = INACTIVE) => {
        answers = { '/token': { status, body }, '/introspect': introspection };
        return exchangeAt('/introspect');
    };
    const exchangeAt = (introspectionPath?: string) => {
        const url = `http://127.0.0.1:${(provider.address() as AddressInfo).port}`;
        const introspectionEndpoint = introspectionPath && `${url}${introspectionPath}`;
        const endpoints = async () => ({ jwksUri: new URL(`${url}/certs`), tokenEndpoint: `${url}/token`, introspectionEndpoint });
        return createOidcServiceAccount({ endpoints, clientId: 'chat-api', clientSecret: 'secret' }).exchange('marie-token', 'agent-registry');
    };

    it('gives the exchanged token', async () => {
        assert.equal(await exchange(200, JSON.stringify({ access_token: 'exchanged' })), 'exchanged');
    });

    it("tells the person's token is refused once the provider says it is no longer active", async () => {
        await assert.rejects(exchange(400, INVALID_REQUEST, INACTIVE), PersonTokenRefused);
    });

    it('does not blame a token still active, or one the provider says nothing of', async () => {
        for (const introspection of [ACTIVE, { status: 503, body: '' }, { status: 200, body: 'null' }, { status: 200, body: '<html>' }])
            await assert.rejects(exchange(400, INVALID_REQUEST, introspection), e => !(e instanceof PersonTokenRefused));
        answers = { '/token': { status: 400, body: INVALID_REQUEST } };
        await assert.rejects(exchangeAt(undefined), e => !(e instanceof PersonTokenRefused));
    });

    it("does not blame the person's token for any other failure", async () => {
        const others = ['invalid_client', 'unauthorized_client', 'invalid_scope', 'invalid_target'].map(error => JSON.stringify({ error }));
        for (const body of [...others, JSON.stringify({ error: 'invalid_scope', error_description: 'invalid_request' }), 'null', '<html>'])
            await assert.rejects(exchange(400, body), e => !(e instanceof PersonTokenRefused));
        await assert.rejects(exchange(503, ''), e => !(e instanceof PersonTokenRefused));
    });
});
