Feature: Open a reasoning
  Marie opens a reasoning of the agent to read what it thought; she closes it to read on.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: A reasoning is folded; open, it shows what the agent thought

    @e2e @todo
    Scenario: A reasoning is folded at first
      Given the "Leave" agent has thought in its reply to Marie
      Then the reasoning of the agent is folded

    @e2e @todo
    Scenario: Marie opens a reasoning
      Given the "Leave" agent has thought in its reply to Marie
      When Marie opens the reasoning of the agent
      Then she reads "Marie has 12 days left; three weeks is 15 days."

    @e2e @ui-only @todo
    Scenario: Marie reads the reasoning as the agent thinks
      Given the "Leave" agent thinks slowly
      And Marie has written "Can I take three weeks off in August?" to the "Leave" agent, which thinks
      When Marie opens the reasoning of the agent
      Then she reads "Marie has 12 days left; three weeks is 15 days." once the agent has thought
