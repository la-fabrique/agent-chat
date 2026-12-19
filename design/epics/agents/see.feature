Feature: See the agents of a conversation
  Marie sees which agents a conversation holds, so she knows whom she can name.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed
    And the "Payroll" agent is declared and deployed

  Rule: Marie sees which agents a conversation holds

    @e2e @todo
    Scenario: Marie sees the agents of her conversation
      Given Marie has a conversation with the "Leave" agent
      And Marie has added the "Payroll" agent to that conversation
      When Marie reopens that conversation
      Then she sees that the conversation holds the "Leave" and "Payroll" agents
