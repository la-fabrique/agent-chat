Feature: Add an agent to a conversation
  Marie brings another agent into a conversation under way; it answers knowing what was already said.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: Marie can add an agent to a conversation under way

    @e2e
    Scenario: Marie adds an agent and asks it
      Given the "Payroll" agent is declared and deployed
      And Marie has a conversation with the "Leave" agent
      When Marie adds the "Payroll" agent to that conversation
      And Marie writes "How much does a week of unpaid leave cost me?" to the "Payroll" agent in that conversation
      Then the "Payroll" agent receives the earlier messages of the conversation with the new one

  Rule: The list opened by typing @ also offers the agents Marie can add

    @e2e @ui-only
    Scenario: Marie adds an agent by choosing it after @
      Given the "Payroll" agent is declared and deployed
      And the "Expenses" agent is declared and deployed
      And Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie types "@exp" in the message box
      And Marie chooses to add the "Expenses" agent
      And Marie goes on typing "How do I claim a train ticket?" and sends it
      Then the conversation holds the "Leave", "Payroll" and "Expenses" agents
      And only the "Expenses" agent replies

    @e2e @ui-only
    Scenario: Typing the name of an agent by hand does not add it
      Given the "Payroll" agent is declared and deployed
      And the "Expenses" agent is declared and deployed
      And Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie types "@Expenses How do I claim a train ticket?" in the message box
      Then she cannot send her message
      And the conversation holds only the "Leave" and "Payroll" agents

  Rule: An agent joins the conversation with the first message Marie sends it

    @e2e @ui-only
    Scenario: An agent chosen after @ is not in the conversation yet
      Given the "Payroll" agent is declared and deployed
      And Marie has a conversation with the "Leave" agent
      When Marie types "@pay" in the message box
      And Marie chooses to add the "Payroll" agent
      Then the conversation holds only the "Leave" agent

    @e2e @ui-only
    Scenario: Marie changes her mind before sending
      Given the "Payroll" agent is declared and deployed
      And Marie has a conversation with the "Leave" agent
      When Marie types "@pay" in the message box
      And Marie chooses to add the "Payroll" agent
      And Marie erases "@Payroll" from her message
      And Marie goes on typing "And next year?" and sends it
      Then only the "Leave" agent replies
      And the conversation holds only the "Leave" agent

  @ADR-17
  Rule: Only an agent offered to the person can be added

    Scenario: Jean cannot add an agent not meant for him
      Given the "Payroll" agent is declared and deployed for the "hr" group
      And Jean has a conversation with the "Leave" agent
      When Jean tries to add the "Payroll" agent to that conversation
      Then he is told the agent is not available to him

  @ADR-29
  Rule: An agent must be added before Marie can write to it

    Scenario: Marie writes to an agent the conversation does not hold
      Given the "Payroll" agent is declared and deployed
      And Marie has a conversation with the "Leave" agent
      When Marie writes "How much does a week of unpaid leave cost me?" to the "Payroll" agent in that conversation
      Then she is told the "Payroll" agent is not in the conversation
      And the "Payroll" agent receives nothing

  @ADR-26
  Rule: An agent added to a conversation already started does not speak first

    Scenario: An agent with an opening message added under way waits to be named
      Given the "Payroll" agent is declared and deployed with the opening message "Greet the user."
      And Marie has a conversation with the "Leave" agent
      When Marie adds the "Payroll" agent to that conversation
      Then the "Payroll" agent receives nothing
