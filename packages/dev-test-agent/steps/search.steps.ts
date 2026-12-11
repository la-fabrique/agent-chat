// Searching a person's conversations: those that mention a word, in their title or their messages.
import { When } from '@cucumber/cucumber';
import type { ScenarioWorld } from './world.ts';

When('{word} searches her/their conversations for {quoted}', async function (this: ScenarioWorld, person: string, text: string) {
    this.listed = (await (await this.chat(person)).search(text)).map(c => c.id);
});
