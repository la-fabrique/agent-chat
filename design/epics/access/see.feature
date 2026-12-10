Feature: See the agents meant for me
  In the list of agents, Marie sees the agents she may use, and only those. The "Leave" agent is meant for everyone,
  the "Payroll" agent for the "hr" group, which Marie is in and Jean and Paul are not.

  Background:
    Given the "Leave" agent is declared and deployed
    And the "Payroll" agent is declared and deployed for the "hr" group

  @ADR-17
  Rule: An agent meant for some groups is offered only to their members

    @todo @e2e
    Scenario: Marie, in HR, sees the Payroll agent
      Given Marie is signed in to the chat
      When Marie opens the list of agents
      Then she sees the "Payroll" agent

    @todo
    Scenario: Jean, in finance, does not see the Payroll agent
      When Jean signs in to the chat
      And Jean opens the list of agents
      Then he does not see the "Payroll" agent

  @ADR-17
  Rule: An agent meant for no group in particular is offered to everyone

    @todo
    Scenario: Paul, in no group, sees the Leave agent
      When Paul signs in to the chat
      And Paul opens the list of agents
      Then he sees the "Leave" agent
