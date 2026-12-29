Feature: See the agents of a conversation
  Marie sees which agents a conversation holds, so she knows whom she can name.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed
    And the "Payroll" agent is declared and deployed

  Rule: Marie sees which agents a conversation holds

    @e2e
    Scenario: Marie sees the agents of her conversation
      Given Marie has a conversation with the "Leave" agent
      And Marie has added the "Payroll" agent to that conversation
      And Marie writes "How much does a week of unpaid leave cost me?" to the "Payroll" agent in that conversation
      When Marie reopens that conversation
      Then she sees that the conversation holds the "Leave" and "Payroll" agents

  Rule: The header names the first three agents, then counts the others

    @e2e @ui-only
    Scenario: Marie sees at a glance that her conversation holds five agents
      Given the "Expenses" agent is declared and deployed
      And the "Travel" agent is declared and deployed
      And the "Training" agent is declared and deployed
      And Marie has a conversation with the "Leave" and "Payroll" agents
      When Marie writes to the "Expenses", "Travel" and "Training" agents in that conversation
      Then the header shows the "Leave", "Payroll" and "Expenses" agents, then "+2"
