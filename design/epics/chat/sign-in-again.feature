Feature: Sign in again when the session has ended
  Marie signs out from another app of the company, which ends her session in the chat too. The chat sends her back to
  sign in, instead of failing on each action.

  Background:
    Given the "Leave" agent is declared and deployed
    And Marie is signed in to the chat

  Rule: Marie is sent back to sign in once her session has ended

    @e2e @ui-only
    Scenario: Marie comes back to the chat after signing out from another app
      When Marie signs out from another app
      And Marie comes back to the chat
      Then she is asked to sign in

    @e2e @ui-only
    Scenario: Marie writes in a chat that stayed on screen while she signed out from another app
      Given Marie signed in to the chat a few minutes ago
      And Marie is writing "How many days of leave do I have left?" to the "Leave" agent
      When Marie signs out from another app
      And Marie sends her message
      Then she is asked to sign in
