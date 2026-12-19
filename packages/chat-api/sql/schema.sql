-- Chat database: each person's conversations, their agents, their messages and files, which the chat sends again to the agents on every run.
-- Applied at every start, without effect when already in place.
CREATE SCHEMA IF NOT EXISTS chat;

CREATE TABLE IF NOT EXISTS chat.conversations (
    id uuid PRIMARY KEY,
    -- The person's username (preferred_username of the realm).
    owner text NOT NULL,
    -- Start of the person's first message, cut at 80 characters.
    title text NOT NULL DEFAULT '',
    -- Title given by the person, which replaces the previous one; null, the start of the first message comes back.
    custom_title text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    -- Archived: out of the list, nothing deleted; a new message puts it back in the list.
    archived boolean NOT NULL DEFAULT false
);

-- Database created by an earlier schema: the schema is replayed at every start and completes the table.
ALTER TABLE chat.conversations ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false;
ALTER TABLE chat.conversations ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT '';
ALTER TABLE chat.conversations ADD COLUMN IF NOT EXISTS custom_title text;
-- Listed once the person wrote in it: a greeting of the agent left unanswered stays out of the list.
ALTER TABLE chat.conversations ADD COLUMN IF NOT EXISTS listed boolean NOT NULL DEFAULT true;

-- Each person's paged list, active or archived: cursor on (updated_at, id). Greetings left unanswered are not listed.
DROP INDEX IF EXISTS chat.conversations_owner_updated_at;
DROP INDEX IF EXISTS chat.conversations_owner_list;
CREATE INDEX IF NOT EXISTS conversations_owner_listed ON chat.conversations (owner, archived, updated_at DESC, id DESC) WHERE listed;

CREATE TABLE IF NOT EXISTS chat.messages (
    conversation_id uuid NOT NULL REFERENCES chat.conversations (id) ON DELETE CASCADE,
    -- Identifier given by the web app (the person's message) or the agent (its reply).
    id text NOT NULL,
    -- Order in which the chat wrote the messages.
    position bigint GENERATED ALWAYS AS IDENTITY,
    role text NOT NULL CHECK (role IN ('user', 'assistant')),
    -- Text only: what the agent wrote, even when its reply was stopped or failed.
    text text NOT NULL,
    PRIMARY KEY (conversation_id, id)
);

-- A question of the agent: a message of the agent with the choices it offers, under an identifier of the chat; the
-- agent's call, which an agent may number afresh on every run; the person's answer, one of the choices, once given.
-- Null on every other message.
ALTER TABLE chat.messages ADD COLUMN IF NOT EXISTS choices jsonb;
ALTER TABLE chat.messages ADD COLUMN IF NOT EXISTS answer text;
ALTER TABLE chat.messages ADD COLUMN IF NOT EXISTS tool_call_id text;

-- The message the chat sent the agent for it to speak first: the agent gets it on every run, the person never sees it.
ALTER TABLE chat.messages ADD COLUMN IF NOT EXISTS opening boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS messages_conversation_order ON chat.messages (conversation_id, position);

-- An action the agent ran itself, never sent back to it: the tool, what the agent sent it, what it got back once it came,
-- whether the reply failed before the result, and whether it finished without one, which an agent need not send. Null
-- on every other message; `tool_call_id` holds the agent's call.
ALTER TABLE chat.messages ADD COLUMN IF NOT EXISTS tool text;
ALTER TABLE chat.messages ADD COLUMN IF NOT EXISTS tool_input text;
ALTER TABLE chat.messages ADD COLUMN IF NOT EXISTS tool_result text;
ALTER TABLE chat.messages ADD COLUMN IF NOT EXISTS failed boolean NOT NULL DEFAULT false;
ALTER TABLE chat.messages ADD COLUMN IF NOT EXISTS finished boolean NOT NULL DEFAULT false;

-- What the agent thought, never sent back to it: the text it streamed, and whether it ended, once the agent stopped
-- thinking or its reply ended. Null on every other message.
ALTER TABLE chat.messages ADD COLUMN IF NOT EXISTS reasoning text;
ALTER TABLE chat.messages ADD COLUMN IF NOT EXISTS reasoning_ended boolean NOT NULL DEFAULT false;

-- The agent that wrote the message, or the one an opening message is for, by its registry name; null on a message of
-- the person. Two agents may give their messages the same identifier: an agent's reply is kept under an identifier
-- that starts with its registry name.
ALTER TABLE chat.messages ADD COLUMN IF NOT EXISTS agent text;

-- The agents of each conversation, in the order they joined.
CREATE TABLE IF NOT EXISTS chat.conversation_agents (
    conversation_id uuid NOT NULL REFERENCES chat.conversations (id) ON DELETE CASCADE,
    -- Agent of the catalog, by its registry name.
    agent text NOT NULL,
    -- Name shown for the agent when it joined: its replies keep it once the agent is no longer offered.
    name text NOT NULL,
    -- The conversation's thread at that agent, known only to the chat.
    context_id text NOT NULL,
    position bigint GENERATED ALWAYS AS IDENTITY,
    PRIMARY KEY (conversation_id, agent)
);

-- The agents a message of the person names, each from the run that asked it first: their replies keep that order.
CREATE TABLE IF NOT EXISTS chat.message_agents (
    conversation_id uuid NOT NULL,
    message_id text NOT NULL,
    agent text NOT NULL,
    asked_at timestamptz NOT NULL,
    PRIMARY KEY (conversation_id, message_id, agent),
    FOREIGN KEY (conversation_id, message_id) REFERENCES chat.messages (conversation_id, id) ON DELETE CASCADE
);

-- Database created when a conversation had a single agent, kept in its row: the agent joins the conversation's agents,
-- its messages take its name and the person's messages name it; the columns then go away, so this runs once.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'chat' AND table_name = 'conversations' AND column_name = 'agent') THEN
        EXECUTE 'INSERT INTO chat.conversation_agents (conversation_id, agent, name, context_id)
                 SELECT id, agent, agent_name, context_id FROM chat.conversations ORDER BY created_at ON CONFLICT DO NOTHING';
        EXECUTE 'UPDATE chat.messages m SET agent = c.agent FROM chat.conversations c
                 WHERE c.id = m.conversation_id AND m.agent IS NULL AND (m.role = ''assistant'' OR m.opening)';
        EXECUTE 'INSERT INTO chat.message_agents (conversation_id, message_id, agent, asked_at)
                 SELECT m.conversation_id, m.id, c.agent, c.created_at FROM chat.messages m JOIN chat.conversations c ON c.id = m.conversation_id
                 WHERE m.role = ''user'' AND NOT m.opening ON CONFLICT DO NOTHING';
        ALTER TABLE chat.conversations DROP COLUMN agent, DROP COLUMN agent_name, DROP COLUMN context_id;
    END IF;
END $$;

-- Search of the conversation list: a text found anywhere (ILIKE '%…%') in the messages the person reads and in their
-- answers. Trigram indexes serve it from three characters; pg_trgm is a trusted extension, which the owner of the
-- database may create.
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA chat;
CREATE INDEX IF NOT EXISTS messages_searched_text ON chat.messages USING gin (text chat.gin_trgm_ops) WHERE NOT opening AND tool IS NULL;
CREATE INDEX IF NOT EXISTS messages_searched_answer ON chat.messages USING gin (answer chat.gin_trgm_ops) WHERE answer IS NOT NULL;

-- What each person chose for the chat, with their account: one row once they chose, none before.
CREATE TABLE IF NOT EXISTS chat.preferences (
    -- The person's username (preferred_username of the realm).
    owner text PRIMARY KEY,
    -- The dictated message leaves as soon as the person turns off the microphone.
    send_when_dictation_stops boolean NOT NULL DEFAULT false
);

-- Files the person attached to a message, in the order attached, with their bytes: the person opens them again, and the
-- agent reads them in the run that answers that message only, later runs naming them.
CREATE TABLE IF NOT EXISTS chat.files (
    conversation_id uuid NOT NULL,
    message_id text NOT NULL,
    -- Identifier given by the chat.
    id text NOT NULL,
    position smallint NOT NULL,
    name text NOT NULL,
    mime_type text NOT NULL,
    size integer NOT NULL,
    content bytea NOT NULL,
    PRIMARY KEY (conversation_id, id),
    FOREIGN KEY (conversation_id, message_id) REFERENCES chat.messages (conversation_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS files_message_order ON chat.files (conversation_id, message_id, position);
