import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createAppLinks } from '../src/app-links/application/app-links.ts';
import { parseAppLinks } from '../src/app-links/domain/app-link.ts';

const intranet = { label: { key: 'appLinks.intranet', fallback: 'Intranet' }, url: 'https://intranet.example.com' };
const hrPortal = { label: { key: 'appLinks.hrPortal', fallback: 'HR portal' }, url: 'https://hr.example.com', newTab: true, groups: ['hr'] };
const links = createAppLinks({ links: parseAppLinks([intranet, hrPortal]) });

describe('links to other apps', () => {
    it('shows a link meant for some groups only to their members', () => {
        const { groups: _, ...shown } = hrPortal;
        assert.deepEqual(links.of({ groups: ['hr'] }), [intranet, shown]);
        assert.deepEqual(links.of({ groups: ['finance'] }), [intranet]);
    });
    it('shows a link meant for no group in particular to everyone, also to a person in no group', () => {
        assert.deepEqual(links.of({ groups: [] }), [intranet]);
    });
    it('shows no link when the company offers none', () => {
        assert.deepEqual(createAppLinks({ links: parseAppLinks([]) }).of({ groups: ['hr'] }), []);
    });
    it('refuses a link meant for an empty list of groups, naming it', () => {
        assert.throws(() => parseAppLinks([{ ...hrPortal, groups: [] }]), /"appLinks.hrPortal".*shown to no one/);
    });
    it('refuses an unknown field, in the link or in its label, naming the link and the field', () => {
        const { groups, ...open } = hrPortal;
        assert.throws(() => parseAppLinks([{ ...open, group: groups }]), /"appLinks.hrPortal": unknown field "group"/);
        assert.throws(
            () => parseAppLinks([{ ...intranet, label: { key: 'appLinks.intranet', fallbak: 'Intranet' } }]),
            /"appLinks.intranet": unknown field "label.fallbak"/
        );
    });
    it('refuses an address that is not a web address', () => {
        for (const url of ['javascript:alert(1)', 'data:text/html,x', 'hr.example.com', ''])
            assert.throws(() => parseAppLinks([{ ...intranet, url }]), /url must be an http or https address/);
    });
    it('refuses a link without a label key, a file that is not a list, and values not of their type', () => {
        assert.throws(() => parseAppLinks({}), /a list is expected/);
        assert.throws(() => parseAppLinks([{ url: intranet.url }]), /#1: label.key is required/);
        assert.throws(() => parseAppLinks([{ ...intranet, newTab: 'yes' }]), /newTab must be true or false/);
        assert.throws(() => parseAppLinks([{ ...intranet, icon: 3 }]), /icon must be a text/);
        assert.throws(() => parseAppLinks([{ ...intranet, groups: 'hr' }]), /groups must be a list/);
    });
});
