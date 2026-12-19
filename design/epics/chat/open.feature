Feature: Open a conversation
  Marie opens a new conversation; an agent that wants to speak first greets her in her language before she writes.

  Background:
    Given Marie is signed in to the chat

  Rule: An agent that declares an opening message speaks first

    @e2e
    Scenario: The agent greets Marie in her language
      Given the "Leave" agent is declared and deployed with the opening message "Greet the user."
      And Marie's browser is in French
      When Marie opens a new conversation with the "Leave" agent
      Then the "Leave" agent receives only its opening message, with Marie's language "fr"
      And Marie sees the reply of the "Leave" agent as the first message of the conversation

    Scenario: An agent without an opening message waits for Marie
      Given the "Leave" agent is declared and deployed
      When Marie opens a new conversation with the "Leave" agent
      Then the "Leave" agent receives nothing

    Scenario: A conversation Marie goes on with is not opened again
      Given Marie was greeted by the "Leave" agent
      When Marie opens that conversation again
      Then the "Leave" agent receives its opening message only once

    @todo
    Scenario: Each agent chosen that declares an opening message speaks first
      Given the "Leave" agent is declared and deployed with the opening message "Greet the user."
      And the "Payroll" agent is declared and deployed
      When Marie opens a new conversation with the "Leave" and "Payroll" agents
      Then Marie sees the reply of the "Leave" agent as the first message of the conversation
      And the "Payroll" agent receives nothing

    @todo
    Scenario: An agent Marie writes to before it greeted her does not speak first
      Given the "Payroll" agent is declared and deployed with the opening message "Greet the user."
      And Marie has a conversation with the "Leave" and "Payroll" agents where the "Payroll" agent has not greeted her
      When Marie writes "When is the next payday?" to the "Payroll" agent in that conversation
      Then the "Payroll" agent receives Marie's message without its opening message

  Rule: The opening message is never shown to Marie

    Scenario: Marie sees the greeting without the opening message
      Given Marie was greeted by the "Leave" agent
      When Marie writes "How many days of leave do I have left?" in that conversation
      And Marie reopens that conversation
      Then she sees the greeting, her message and the reply of the agent

    Scenario: The agent still gets its opening message with the next messages
      Given Marie was greeted by the "Leave" agent
      When Marie writes "How many days of leave do I have left?" in that conversation
      Then the "Leave" agent receives its opening message, its greeting and Marie's message

    @todo
    Scenario: Another agent does not get the opening message of the agent that greeted
      Given Marie was greeted by the "Leave" agent in a conversation with the "Leave" and "Payroll" agents
      When Marie writes "How much does a week of unpaid leave cost me?" to the "Payroll" agent in that conversation
      Then the "Payroll" agent receives the greeting of the "Leave" agent, without its opening message

    Scenario: Marie's first message titles the conversation
      Given Marie was greeted by the "Leave" agent
      When Marie writes "How many days of leave do I have left?" in that conversation
      Then the conversation is titled "How many days of leave do I have left?"

  Rule: A conversation is listed once Marie writes in it

    Scenario: A greeting alone is not listed
      Given Marie was greeted by the "Leave" agent
      When Marie opens her conversations
      Then she does not see that conversation

    Scenario: The conversation is listed once Marie writes
      Given Marie was greeted by the "Leave" agent
      And Marie writes "How many days of leave do I have left?" in that conversation
      When Marie opens her conversations
      Then she sees that conversation
