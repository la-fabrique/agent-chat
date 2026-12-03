Feature: Choose an agent
  Marie sees the agents the company offers, with what each one does, and picks the one to talk with.

  Background:
    Given Marie is signed in to the chat

  @ADR-2
  Rule: The chat offers the agents declared and deployed in the agent registry

    @e2e
    Scenario: A declared and deployed agent is offered
      Given the "Leave" agent is declared and deployed
      When Marie opens the list of agents
      Then she sees the "Leave" agent

    Scenario: A declared agent without a deployment is not offered
      Given the "Expenses" agent is declared but not deployed
      When Marie opens the list of agents
      Then she does not see the "Expenses" agent

    Scenario: An agent whose deployment is not ready is not offered
      Given the "Expenses" agent is declared and its deployment is not ready
      When Marie opens the list of agents
      Then she does not see the "Expenses" agent

  Rule: An agent is shown by its title and description

    Scenario: The agent shows its title and description
      Given the "Leave" agent is declared and deployed with the description "Answers questions about your leave"
      When Marie opens the list of agents
      Then she sees the "Leave" agent described as "Answers questions about your leave"

    Scenario: An agent without a title is shown by its name
      Given an agent named "leave-agent" without a title is declared and deployed
      When Marie opens the list of agents
      Then she sees the "leave-agent" agent
