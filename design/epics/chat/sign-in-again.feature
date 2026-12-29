Feature: Sign in again when the session has ended
  Marie signs out from another app of the company, which ends her session in the chat too. The chat tells her, or
  sends her back to sign in, instead of failing on each action.

  Background:
    Given the "Leave" agent is declared and deployed
    And Marie is signed in to the chat

  Rule: Marie is told her session has ended when she comes back to the chat, and keeps the message she was writing

    @e2e @ui-only
    Scenario: Marie comes back to the chat after signing out from another app
      Given Marie is writing "How many days of leave do I have left?" to the "Leave" agent
      When Marie signs out from another app
      And Marie comes back to the chat
      Then she is told her session has ended
      And the message she was writing is still there, and cannot be sent
      And she can sign in again from there

    @e2e @ui-only
    Scenario: The chat finds out by itself that the session has ended
      Given Marie is writing "How many days of leave do I have left?" to the "Leave" agent
      When Marie signs out from another app
      And Marie's sign-in expires while the chat reads her conversations
      Then she is told her session has ended
      And the message she was writing is still there, and cannot be sent

  Rule: Once told her session has ended, Marie can stop a reply but not ask an agent for anything

    @e2e @ui-only
    Scenario: Marie stops a reply after her session has ended
      Given Marie has written to the "Leave" agent and its reply is being written
      When Marie signs out from another app
      And Marie comes back to the chat
      Then she is told her session has ended
      When Marie stops the reply
      Then the agent stops writing

    @e2e @ui-only
    Scenario: Marie cannot ask for a new reply after her session has ended
      Given Marie has a conversation with the "Leave" agent
      When Marie signs out from another app
      And Marie comes back to the chat
      Then she is told her session has ended
      And she still sees the agent's reply, and cannot ask for a new one

    @e2e @ui-only
    Scenario: Marie cannot answer a question after her session has ended
      Given the "Leave" agent has asked Marie "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"
      When Marie signs out from another app
      And Marie comes back to the chat
      Then she is told her session has ended
      And she still sees the question, and cannot answer it

  Rule: A message sent after the session has ended sends Marie back to sign in

    @e2e @ui-only
    Scenario: Marie writes in a chat that stayed on screen while she signed out from another app
      Given Marie signed in to the chat a few minutes ago
      And Marie is writing "How many days of leave do I have left?" to the "Leave" agent
      When Marie signs out from another app
      And Marie sends her message
      Then she is asked to sign in
