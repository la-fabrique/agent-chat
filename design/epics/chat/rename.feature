Feature: Rename a conversation
  Marie gives a conversation a title of her own to find it more easily.

  Background:
    Given the "Leave" agent is declared and deployed

  Rule: Marie can rename her conversation

    @e2e
    Scenario: Marie renames a conversation
      Given Marie has a conversation titled "How many days of leave do I have left?"
      When Marie renames it "Leave 2027"
      Then the conversation is titled "Leave 2027"

    Scenario: An empty title brings back the start of the first message
      Given Marie has a conversation titled "How many days of leave do I have left?"
      And Marie has renamed it "Leave 2027"
      When Marie renames it with an empty title
      Then the conversation is titled "How many days of leave do I have left?"

    Scenario: Jean cannot rename Marie's conversation
      Given Marie has a conversation titled "How many days of leave do I have left?"
      When Jean tries to rename Marie's conversation
      Then the conversation is unknown to Jean
