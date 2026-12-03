Feature: Archive a conversation
  Marie clears her list of the conversations she is done with, without losing them.

  Background:
    Given the "Leave" agent is declared and deployed

  Rule: An archived conversation leaves the list without being deleted

    @e2e
    Scenario: Marie archives a conversation
      Given Marie has a conversation with the "Leave" agent
      When Marie archives it
      Then she no longer sees it in her conversations
      And she finds it among her archived conversations

    Scenario: Writing in an archived conversation brings it back
      Given Marie has archived a conversation with the "Leave" agent
      When Marie writes "And next year?" in that conversation
      Then she sees it again in her conversations

    Scenario: Jean cannot archive Marie's conversation
      Given Marie has a conversation with the "Leave" agent
      When Jean tries to archive Marie's conversation
      Then the conversation is unknown to Jean
