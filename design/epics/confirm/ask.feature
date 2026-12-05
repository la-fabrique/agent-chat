Feature: See an agent's question
  The agent asks Marie before it acts; she sees its question and the choices it offers in the conversation.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: The chat offers every agent a way to ask Marie a question

   
    Scenario: The agent can ask with every message
      When Marie writes "Book me the week of the 12th" to the "Leave" agent
      Then the "Leave" agent can ask Marie a question

  Rule: The agent's question appears in the conversation with the choices it offers

    @e2e
    Scenario: Marie sees the agent's question and its choices
      Given the "Leave" agent asks "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"
      When Marie writes "Book me the week of the 12th" to the "Leave" agent
      Then Marie sees the question "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"

    Scenario: An agent that asks nothing replies as usual
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then the "Leave" agent replies in a new conversation

  Rule: A question waits for Marie's answer, also after she leaves

    @e2e
    Scenario: Marie finds the question waiting when she comes back
      Given the "Leave" agent has asked Marie "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"
      When Marie reopens that conversation
      Then Marie sees the question "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"

    @e2e
    Scenario: The question waits while the agent is still writing
      Given the "Leave" agent asks "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel", then writes on
      And Marie has written "Book me the week of the 12th" to the "Leave" agent, which is still writing
      When Marie reopens that conversation
      Then Marie sees the question "Book leave from Dec 12 to Dec 16?" but cannot answer it until the agent has finished writing
