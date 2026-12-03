Feature: List conversations
  Marie finds her conversations in one list, the latest first, each with a title she recognises.

  Background:
    Given the "Leave" agent is declared and deployed

  Rule: Each person sees only their own conversations

    @e2e
    Scenario: Marie sees her conversation
      Given Marie has a conversation with the "Leave" agent
      When Marie opens her conversations
      Then she sees that conversation

    Scenario: Jean does not see Marie's conversation
      Given Marie has a conversation with the "Leave" agent
      When Jean opens their conversations
      Then Jean does not see Marie's conversation

  Rule: The most recent conversation comes first

    Scenario: The conversation written to last comes first
      Given Marie has two conversations with the "Leave" agent
      When Marie writes in the older one
      Then that conversation comes first in her conversations

  Rule: A conversation is titled by the start of its first message

    Scenario: The first message titles the conversation
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then the conversation is titled "How many days of leave do I have left?"

    Scenario: Later messages do not change the title
      Given Marie has a conversation titled "How many days of leave do I have left?"
      When Marie writes "And next year?" in that conversation
      Then the conversation is still titled "How many days of leave do I have left?"
