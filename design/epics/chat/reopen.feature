Feature: Reopen a conversation
  Marie comes back to a conversation, reads it again and goes on with the same agents.

  Background:
    Given the "Leave" agent is declared and deployed

  Rule: Marie goes on with a conversation where she left it

    @e2e
    Scenario: Marie reopens a conversation from an earlier session
      Given Marie had a conversation with the "Leave" agent in an earlier session
      When Marie reopens that conversation
      Then she sees its messages and the agent's replies
      And she can write to the "Leave" agent in it

    @todo
    Scenario: Marie reopens a conversation with two agents
      Given the "Payroll" agent is declared and deployed
      And Marie had a conversation with the "Leave" and "Payroll" agents in an earlier session
      When Marie reopens that conversation
      Then she sees each reply under the name of its agent
      And she can write to the "Leave" and "Payroll" agents in it

    Scenario: Jean cannot open Marie's conversation
      Given Marie has a conversation with the "Leave" agent
      When Jean tries to open Marie's conversation
      Then the conversation is unknown to Jean
