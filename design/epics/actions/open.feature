Feature: Open an action
  Marie opens an action of the agent to see what it sent and what it got back; she closes it to read on.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: An action is folded; open, it shows what the agent sent and what it got back

    @e2e
    Scenario: An action is folded at first
      Given the "Leave" agent has read the leave balance in its reply to Marie
      Then the action "Read leave balance" is folded

    @e2e
    Scenario: Marie opens an action
      Given the "Leave" agent has read the leave balance in its reply to Marie
      When Marie opens the action "Read leave balance"
      Then she sees that the agent sent '{"employee":"marie"}' and got back '{"days_left":12}'

    @e2e
    Scenario: Marie opens the action of one reply only
      Given the "Leave" agent has read the leave balance in each of its two replies to Marie
      When Marie opens the action "Read leave balance" of the first reply
      Then the action "Read leave balance" of the second reply is folded

  Rule: An action Marie opened stays open while the reply goes on

    @e2e
    Scenario: An open action stays open when the next one joins its line
      Given the "Leave" agent reads the leave balance, then the team calendar, slowly
      And Marie has written "Can I take the week of the 12th?" to the "Leave" agent, which runs an action
      When Marie opens the action "Read leave balance"
      Then she still sees what the agent sent for "Read leave balance" once the line reads "Ran 2 actions"

    @e2e
    Scenario: A reopened conversation shows every action folded
      Given the "Leave" agent has read the leave balance in its reply to Marie
      And Marie has opened the action "Read leave balance"
      When Marie reopens that conversation
      Then the action "Read leave balance" is folded
