import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { claimAt } from '../src/identity/adapters/oidc-discovery.ts';

describe('claims of a token, named as each identity provider names them', () => {
    const payload = {
        groups: ['hr'],
        realm_access: { roles: ['resource-editor'] },
        'https://example.com/groups': ['payroll'],
        name: 'Marie'
    };

    it('reads a claim by its name', () => assert.deepEqual(claimAt(payload, 'groups'), ['hr']));

    it('reads a nested claim by a dotted path', () => assert.deepEqual(claimAt(payload, 'realm_access.roles'), ['resource-editor']));

    it('reads a claim whose name holds dots as is first', () => assert.deepEqual(claimAt(payload, 'https://example.com/groups'), ['payroll']));

    it('finds nothing for a missing claim, or a path through a plain value', () => {
        assert.equal(claimAt(payload, 'roles'), undefined);
        assert.equal(claimAt(payload, 'name.first'), undefined);
    });
});
