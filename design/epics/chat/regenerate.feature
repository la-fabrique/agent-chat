Feature: Ask for a new reply
  Marie is not satisfied with a reply and asks the agent to write another one to the same message.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: Marie can ask the agent for a new reply to her last message

    @e2e
    Scenario: Marie gets a new reply
      Given Marie has a conversation with the "Leave" agent
      When Marie asks for a new reply to her last message
      Then the "Leave" agent writes a new reply to the same message

    @e2e
    Scenario: Marie can ask for a new reply when the agent failed during an action
      Given the "Leave" agent fails while it reads the leave balance
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then Marie can ask for a new reply to her last message

  Rule: A new reply replaces the previous one

    Scenario: The previous reply is gone
      Given Marie has a conversation with the "Leave" agent
      When Marie asks for a new reply to her last message
      Then the conversation keeps only the new reply to that message
      And the "Leave" agent no longer receives the previous reply with the next messages
