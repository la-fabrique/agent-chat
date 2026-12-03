import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { problemOf } from '../src/shared/errors.ts';
import { languageOf } from '../src/shared/language.ts';

describe('language of the texts written for the person', () => {
    it('speaks the language the browser prefers, whatever its region', () => {
        assert.equal(languageOf('fr-FR,fr;q=0.9,en;q=0.8'), 'fr');
        assert.equal(languageOf('en-GB'), 'en');
    });

    it('follows the weights rather than the order of the header', () => {
        assert.equal(languageOf('en;q=0.5, fr;q=0.8'), 'fr');
    });

    it('takes the first spoken language when the preferred ones are not spoken', () => {
        assert.equal(languageOf('de-DE, de;q=0.9, fr;q=0.7, en;q=0.6'), 'fr');
    });

    it('never picks a language refused with a weight of 0', () => {
        assert.equal(languageOf('fr;q=0, en;q=0.1'), 'en');
    });

    it('speaks English without a header or without a spoken language in it', () => {
        assert.equal(languageOf(undefined), 'en');
        assert.equal(languageOf(''), 'en');
        assert.equal(languageOf('de, it'), 'en');
    });
});

describe('problem details of an error', () => {
    it('gives the stable code, the status and a title in the language asked for', () => {
        assert.deepEqual(problemOf('agent_unreachable', 'fr'), {
            type: 'https://la-fabrique.github.io/agent-chat/problems/agent-unreachable',
            title: 'agent injoignable',
            status: 502,
            code: 'agent_unreachable'
        });
        assert.equal(problemOf('agent_unreachable', 'en').title, 'the agent cannot be reached');
    });
});
