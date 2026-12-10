Feature: Write to an agent meant for me
  Marie writes only to the agents she may use: knowing an agent's name is not enough to reach it. The "Payroll" agent
  is meant for the "hr" group, which Marie is in and Jean is not.

  Background:
    Given the "Payroll" agent is declared and deployed for the "hr" group

  @ADR-17
  Rule: Only a member of its groups can write to an agent

    @todo
    Scenario: Marie, in HR, writes to the Payroll agent
      Given Marie is signed in to the chat
      When Marie writes "When is my next payslip?" to the "Payroll" agent
      Then the "Payroll" agent replies in a new conversation

    @todo
    Scenario: Jean, in finance, cannot write to the Payroll agent
      When Jean signs in to the chat
      And Jean writes "When is my next payslip?" to the "Payroll" agent
      Then he is told the agent is not available to him
      And the "Payroll" agent receives nothing

    @todo
    Scenario: Marie, no longer in HR, cannot go on with the Payroll agent
      Given Marie is signed in to the chat
      And Marie has a conversation with the "Payroll" agent
      And Marie is no longer in the "hr" group
      When Marie writes "Thanks" in that conversation
      Then she is told the agent is no longer available
