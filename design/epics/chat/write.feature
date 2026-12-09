Feature: Write to an agent
  Marie writes to the agent she chose and reads its reply as it is written.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: A conversation talks with the single agent chosen when it starts

    @e2e
    Scenario: Marie starts a conversation with an agent
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then the "Leave" agent replies in a new conversation

    Scenario: An agent no longer offered cannot be written to
      Given Marie has a conversation with the "Leave" agent
      And the "Leave" agent is no longer offered
      When Marie writes "Thanks" in that conversation
      Then she is told the agent is no longer available

  Rule: The reply appears as the agent writes it

    @e2e
    Scenario: The reply arrives piece by piece
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then she sees the reply grow as the agent writes it

  Rule: A web address in a reply opens in a new tab

    @e2e @ui-only
    Scenario: Marie opens the page the agent points to
      Given the "Leave" agent gives the address of the leave policy in its reply
      When Marie writes "Where is the leave policy?" to the "Leave" agent
      And Marie clicks the address in the reply
      Then the leave policy opens in a new tab and the conversation stays open

    @e2e @ui-only
    Scenario: An unsafe address in a reply is not a link
      Given the "Leave" agent gives an unsafe address in its reply
      When Marie writes "Where is the leave policy?" to the "Leave" agent
      Then the unsafe address is not a link in the reply

  @ADR-3
  Rule: The agent receives the whole conversation with every message

    Scenario: The agent gets the earlier messages
      Given Marie has a conversation with the "Leave" agent
      When Marie writes "And next year?" in that conversation
      Then the "Leave" agent receives the earlier messages of the conversation with the new one

  @ADR-4
  Rule: The chat authenticates to each agent the way the agent declares

    Scenario: An agent that requires a fixed token replies
      Given the "Payroll" agent is declared and deployed and requires a fixed token
      When Marie writes "When is the next payday?" to the "Payroll" agent
      Then the "Payroll" agent replies in a new conversation

    Scenario: An agent whose fixed token is missing cannot be reached
      Given the "Payroll" agent is declared and deployed and requires a fixed token that is missing
      When Marie writes "When is the next payday?" to the "Payroll" agent
      Then she is told the agent cannot be reached

    Scenario: An agent that requires no token replies
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then the "Leave" agent replies in a new conversation

  Rule: An agent error is shown in the conversation

    @e2e
    Scenario: The agent fails while replying
      Given the "Leave" agent fails while replying
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then she sees in the conversation that the agent failed

    Scenario: The link between the chat and the agent is cut during a reply
      Given the link between the chat and the "Leave" agent is cut while it replies
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then she sees in the conversation that the agent failed
