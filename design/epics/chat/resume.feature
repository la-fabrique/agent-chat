Feature: Resume a reply
  Marie's connection drops while the agent replies; when it comes back, she gets the whole reply.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: A reply cut by Marie's connection goes on when she comes back

    Scenario: Marie's connection drops during a reply
      Given Marie has written to the "Leave" agent and its reply is being written
      When Marie's connection drops and comes back
      Then she sees the whole reply of the "Leave" agent

    @todo
    Scenario: Marie's connection drops during two replies
      Given the "Payroll" agent is declared and deployed
      And Marie has written to the "Leave" and "Payroll" agents and their replies are being written
      When Marie's connection drops and comes back
      Then she sees the whole replies of the "Leave" and "Payroll" agents
