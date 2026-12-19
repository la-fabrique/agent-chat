Feature: See the agent's actions
  Marie sees, under the agent's message, each action it runs for her, and whether it runs, is done, did not work or
  was interrupted.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: Each action the agent runs appears in the conversation, where it happened

    @e2e
    Scenario: Marie sees the action the agent ran before its reply
      Given the "Leave" agent reads the leave balance before it replies
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then Marie sees the action "Read leave balance" done, before the reply of the "Leave" agent

    @e2e
    Scenario: What the agent writes after an action comes after it, even in a message it began before
      Given the "Leave" agent reads the leave balance in the middle of a message it goes on with after
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then Marie sees the action "Read leave balance" done, before the reply of the "Leave" agent

    @e2e @todo
    Scenario: Marie sees the actions of each agent under its own reply
      Given the "Payroll" agent is declared and deployed
      And the "Leave" agent reads the leave balance before it replies
      And the "Payroll" agent reads the payslip before it replies
      When Marie writes "How much does a week of unpaid leave cost me?" to the "Leave" and "Payroll" agents
      Then Marie sees the action "Read leave balance" done, before the reply of the "Leave" agent
      And Marie sees the action "Read payslip" done, before the reply of the "Payroll" agent

    Scenario: An agent that runs no action replies as usual
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then the "Leave" agent replies in a new conversation
      And Marie sees no action in the conversation

  Rule: An action says in its label whether it runs, is done, did not work or was interrupted

    @e2e
    Scenario: Marie sees the action while the agent runs it
      Given the "Leave" agent reads the leave balance slowly
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent, which runs an action
      Then Marie sees the action "Read leave balance" running

    @e2e
    Scenario: An action whose result the agent does not tell is done once the reply ends
      Given the "Leave" agent reads the leave balance without telling what it got back, before it replies
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then Marie sees the action "Read leave balance" done, before the reply of the "Leave" agent

    @e2e
    Scenario: An action the agent could not finish did not work
      Given the "Leave" agent fails while it reads the leave balance
      When Marie writes "How many days of leave do I have left?" to the "Leave" agent
      Then Marie sees the action "Read leave balance" that did not work

    @e2e
    Scenario: An action under way when Marie stops the reply is interrupted
      Given the "Leave" agent reads the leave balance slowly
      And Marie has written "How many days of leave do I have left?" to the "Leave" agent, which runs an action
      When Marie stops the reply
      Then Marie sees the action "Read leave balance" interrupted

  Rule: Adjacent actions share one line that opens to each of them

    @e2e
    Scenario: Three actions in a row share one line
      Given the "Leave" agent reads the leave balance, the team calendar and the leave policy before it replies
      When Marie writes "Can I take the week of the 12th?" to the "Leave" agent
      Then Marie sees one line "Ran 3 actions" that opens to "Read leave balance", "Read team calendar" and "Read leave policy"

    Scenario: Actions apart from each other keep their own line
      Given the "Leave" agent reads the leave balance, writes, then reads the team calendar
      When Marie writes "Can I take the week of the 12th?" to the "Leave" agent
      Then Marie sees the actions "Read leave balance" and "Read team calendar" on two lines

    @todo
    Scenario: Actions of two agents keep their own line
      Given the "Payroll" agent is declared and deployed
      And the "Leave" agent reads the leave balance before it replies
      And the "Payroll" agent reads the payslip before it replies
      When Marie writes "How much does a week of unpaid leave cost me?" to the "Leave" and "Payroll" agents
      Then Marie sees the actions "Read leave balance" and "Read payslip" on two lines

  Rule: An action that asks Marie something stays in view

    @e2e
    Scenario: The agent's question stays in view after its action
      Given the "Leave" agent reads the leave balance, then asks "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"
      When Marie writes "Book me the week of the 12th" to the "Leave" agent
      Then Marie sees the action "Read leave balance" done
      And Marie sees the question "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"

  Rule: The actions stay in the conversation

    @e2e
    Scenario: Marie finds the agent's action when she comes back
      Given the "Leave" agent has read the leave balance in its reply to Marie
      When Marie reopens that conversation
      Then Marie sees the action "Read leave balance" done, before the reply of the "Leave" agent

    @e2e
    Scenario: An action under way when the conversation is reopened still runs
      Given the "Leave" agent reads the leave balance slowly
      And Marie has written "How many days of leave do I have left?" to the "Leave" agent, which runs an action
      When Marie reopens that conversation
      Then Marie sees the action "Read leave balance" running
