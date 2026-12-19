Feature: Name agents in a message
  In a conversation with several agents, Marie names the agents her message is for; only they reply,
  each in its own reply, and she can talk to one while another still writes.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed
    And the "Payroll" agent is declared and deployed

  Rule: An agent replies only when the message names it

    @e2e @todo
    Scenario: Only the agent named replies
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      When Marie writes "And over two weeks?" to the "Payroll" agent in that conversation
      Then only the "Payroll" agent replies

    @todo
    Scenario: A message that names no agent gets no reply
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      When Marie writes "Thanks" in that conversation
      Then no agent replies

  Rule: The only agent of a conversation replies without being named

    Scenario: Marie writes to the only agent without naming it
      Given Marie has a conversation with the "Leave" agent
      When Marie writes "And next year?" in that conversation
      Then the "Leave" agent receives the earlier messages of the conversation with the new one

  Rule: Each agent named writes its own reply, under its own name

    @e2e @todo
    Scenario: Two agents named reply side by side
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      When Marie writes "How much does a week of unpaid leave cost me?" to the "Leave" and "Payroll" agents in that conversation
      Then the "Leave" and "Payroll" agents each reply under their own name
      And the two replies keep the order in which Marie named the agents

  Rule: Marie can write to an agent while another one replies

    @todo
    Scenario: Marie asks Leave while Payroll still writes
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the "Payroll" agent is writing its reply
      When Marie writes "How many days do I have left?" to the "Leave" agent in that conversation
      Then the "Leave" agent replies
      And the "Payroll" agent goes on writing its reply

  Rule: An agent still writing its reply cannot be named

    @todo
    Scenario: Marie names an agent that is busy
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the "Payroll" agent is writing its reply
      When Marie writes "And over two weeks?" to the "Payroll" agent in that conversation
      Then she is told the "Payroll" agent is busy
      And the "Payroll" agent goes on writing its reply
