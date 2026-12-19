Feature: Stop a reply
  Marie stops a reply she no longer needs, and can write again at once; the other replies go on.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: Marie can stop a reply while it is written

    @e2e
    Scenario: Marie stops the reply
      Given Marie has written to the "Leave" agent and its reply is being written
      When Marie stops the reply
      Then the agent stops writing
      And Marie does not see the reply as failed
      And Marie can write again in the conversation

    @todo
    Scenario: Stopping one reply leaves the other going
      Given the "Payroll" agent is declared and deployed
      And Marie has written to the "Leave" and "Payroll" agents and their replies are being written
      When Marie stops the reply of the "Payroll" agent
      Then the "Payroll" agent stops writing
      And the "Leave" agent goes on writing its reply

  @ADR-3
  Rule: A stopped reply keeps what the agent had already written

    Scenario: The start of a stopped reply stays in the conversation
      Given Marie has written to the "Leave" agent and its reply is being written
      When Marie stops the reply
      And Marie writes "Thanks" in that conversation
      Then the start of the stopped reply stays in the conversation
      And the "Leave" agent receives the earlier messages of the conversation with the new one
