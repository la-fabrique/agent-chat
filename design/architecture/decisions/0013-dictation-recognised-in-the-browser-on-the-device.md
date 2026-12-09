---
status: accepted
date: 2026-12-08
elements: [businessUser, chatUi, chatApi, chatDb]
supersedes: null
superseded-by: null
---
# 0013. Dictation is recognised by the browser, on the person's computer only

## Context

The person speaks instead of typing: their words must appear in the message box as they speak, in their language,
French included, and their voice must never leave their computer. The agent must receive an ordinary written message,
so that any AG-UI agent works without change. The person's choice to send as soon as they stop follows their account.

## Options considered

1. **Recording sent to a transcription service** (OpenAI-compatible `POST /audio/transcriptions`, self-hosted or not).
   + Every browser. − The text only comes once the recording ends; the voice leaves the computer; one more service to
   run.
2. **Streaming transcription service** (for example Voxtral Realtime, self-hosted). + Text as the person speaks, good
   French. − A streaming service and its GPU to run; the voice leaves the computer; no shared standard for the stream.
3. **The browser's speech recognition, on the device** (Web Speech API `SpeechRecognition` with `processLocally`).
   + Text as the person speaks, nothing on our servers, the voice stays on the computer. − Only browsers that recognise
   speech on the device (recent Chromium); the person downloads their language once, with a click.

## Decision

Option 3. The Chat UI uses `SpeechRecognition` with `processLocally: true`, `continuous` and `interimResults`, in the
language the browser prefers (`navigator.language`):
[processLocally](https://developer.mozilla.org/docs/Web/API/SpeechRecognition/processLocally). Before showing the
microphone it asks `SpeechRecognition.available({ langs, processLocally: true })`
([available](https://developer.mozilla.org/docs/Web/API/SpeechRecognition/available_static)): `unavailable`, or no
on-device support at all, hides the microphone; `downloadable` asks the person to download the language through
`SpeechRecognition.install()`, from their click
([install](https://developer.mozilla.org/docs/Web/API/SpeechRecognition/install_static)). Recognition never falls back
to a remote service.

The dictated text goes into the message box and leaves as an ordinary user message: the Chat API and the agent do not
know it was spoken. The choice to send as soon as the person stops is kept by the Chat API in the Chat database, per
person, and read by the Chat UI when it starts.

## Consequences

- Firefox, and browsers without on-device recognition, offer no dictation; typing is unchanged.
- No audio reaches our servers nor any third party; the chat keeps no recording.
- The Chat API stores one preference per person and serves it to its owner only.
- The browser proofs need a recognition double: speech cannot be played to a headless browser's recogniser.
