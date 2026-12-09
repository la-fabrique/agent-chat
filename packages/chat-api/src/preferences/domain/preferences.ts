// What a person chose for the chat, kept with their account so that it follows them from one computer to another.
import { ChatError } from '../../shared/errors.ts';

/** `sendWhenDictationStops`: the dictated message leaves as soon as the person turns off the microphone. */
export type Preferences = { sendWhenDictationStops: boolean };

/** A person who never chose waits to read and correct what they dictated before sending it. */
export const DEFAULT_PREFERENCES: Preferences = { sendWhenDictationStops: false };

/** Preferences sent by the web app; ChatError invalid_preferences when a value is missing or not of its type. */
export function parsePreferences(body: unknown): Preferences {
    const value = (body as { sendWhenDictationStops?: unknown } | null)?.sendWhenDictationStops;
    if (typeof value !== 'boolean') throw new ChatError('invalid_preferences');
    return { sendWhenDictationStops: value };
}
