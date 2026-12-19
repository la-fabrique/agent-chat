Feature: See the agent's reasoning
  Marie sees, under the agent's message, a line for each reasoning of the agent, and whether it is still thinking.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: The agent's reasoning appears in the conversation, where it happened

    @e2e
    Scenario: Marie sees the reasoning of the agent before its reply
      Given the "Leave" agent thinks before it replies
      When Marie writes "Can I take three weeks off in August?" to the "Leave" agent
      Then Marie sees the reasoning of the agent done, before the reply of the "Leave" agent

   
    @e2e @todo
    Scenario: Marie sees the reasoning of each agent under its own reply
      Given the "Payroll" agent is declared and deployed
      And the "Leave" agent thinks before it replies
      And the "Payroll" agent thinks before it replies
      When Marie writes "Can I take three weeks off in August?" to the "Leave" and "Payroll" agents
      Then Marie sees the reasoning of the agent done, before the reply of the "Leave" agent
      And Marie sees the reasoning of the agent done, before the reply of the "Payroll" agent

    Scenario: An agent that sends no reasoning replies as usual
      When Marie writes "Can I take three weeks off in August?" to the "Leave" agent
      Then the "Leave" agent replies in a new conversation
      And Marie sees no reasoning in the conversation

  Rule: A reasoning says in its label whether the agent is thinking or has thought

    @e2e
    Scenario: Marie sees the agent thinking
      Given the "Leave" agent thinks slowly
      When Marie writes "Can I take three weeks off in August?" to the "Leave" agent, which thinks
      Then Marie sees the agent thinking

    @e2e
    Scenario: A reasoning under way when Marie stops the reply is over
      Given the "Leave" agent thinks slowly
      And Marie has written "Can I take three weeks off in August?" to the "Leave" agent, which thinks
      When Marie stops the reply
      Then Marie sees the reasoning of the agent done

  Rule: Only reasoning Marie can read is shown

   
    Scenario: Reasoning the agent keeps unreadable shows nothing
      Given the "Leave" agent thinks unreadably before it replies
      When Marie writes "Can I take three weeks off in August?" to the "Leave" agent
      Then the "Leave" agent replies in a new conversation
      And Marie sees no reasoning in the conversation

  Rule: The reasoning stays in the conversation

    @e2e
    Scenario: Marie finds the reasoning of the agent when she comes back
      Given the "Leave" agent has thought in its reply to Marie
      When Marie reopens that conversation
      Then Marie sees the reasoning of the agent done, before the reply of the "Leave" agent

    @e2e
    Scenario: A reasoning under way when the conversation is reopened still goes on
      Given the "Leave" agent thinks slowly
      And Marie has written "Can I take three weeks off in August?" to the "Leave" agent, which thinks
      When Marie reopens that conversation
      Then Marie sees the agent thinking
