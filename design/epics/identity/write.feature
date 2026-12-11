Feature: Write to an agent that knows who writes
  Marie writes to the "Leave" agent, which asks to know who writes for its leave tools. The agent learns it is Marie,
  in a form only its leave tools accept, and learns it again with each message.

  @ADR-19
  Rule: An agent that asks to know who writes learns it with each message

    @todo
    Scenario: The Leave agent learns that Marie writes
      Given the "Leave" agent is declared and deployed and asks to know who writes, for its "leave-api" tools
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then the "Leave" agent replies in a new conversation
      And the "Leave" agent learns that Marie writes, for its "leave-api" tools only

    @todo
    Scenario: The Leave agent learns it again with each message
      Given the "Leave" agent is declared and deployed and asks to know who writes, for its "leave-api" tools
      And Marie has a conversation with the "Leave" agent
      When Marie writes "And next year?" in that conversation
      Then the "Leave" agent learns that Marie writes, for its "leave-api" tools only
      And the "Leave" agent learns it anew with each message

    @todo
    Scenario: An agent that requires a fixed token also learns who writes
      Given the "Payroll" agent is declared and deployed, requires a fixed token and asks to know who writes, for its "leave-api" tools
      When Marie writes "When is the next payday?" to the "Payroll" agent
      Then the "Payroll" agent replies in a new conversation
      And the "Payroll" agent learns that Marie writes, for its "leave-api" tools only

  @ADR-19
  Rule: An agent that does not ask never learns who writes

    @todo
    Scenario: The Leave agent does not learn who writes
      Given the "Leave" agent is declared and deployed
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then the "Leave" agent replies in a new conversation
      And the "Leave" agent does not learn who writes

  @ADR-19
  Rule: An agent the chat cannot tell who writes cannot be reached

    @todo
    Scenario: The tools the agent names are unknown to the company's accounts
      Given the "Leave" agent is declared and deployed and asks to know who writes, for its "unknown-api" tools
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then she is told the agent cannot be reached
      And the "Leave" agent receives nothing
