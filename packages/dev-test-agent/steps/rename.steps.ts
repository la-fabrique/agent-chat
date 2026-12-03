// Renaming a conversation.
import { Given, When } from '@cucumber/cucumber';
import type { ScenarioWorld } from './world.ts';

When('Marie renames it {quoted}', async function (this: ScenarioWorld, title: string) {
    await (await this.chat('Marie')).rename(this.conversation, title);
});

Given('Marie has renamed it {quoted}', async function (this: ScenarioWorld, title: string) {
    await (await this.chat('Marie')).rename(this.conversation, title);
});

When('Marie renames it with an empty title', async function (this: ScenarioWorld) {
    await (await this.chat('Marie')).rename(this.conversation, '');
});

When("Jean tries to rename Marie's conversation", async function (this: ScenarioWorld) {
    const jean = await this.chat('Jean');
    await this.attempt(() => jean.rename(this.conversation, 'Mine now'));
});
