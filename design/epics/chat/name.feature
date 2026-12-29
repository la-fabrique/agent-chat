Feature: Name agents in a message
  In a conversation with several agents, Marie names the agents her message is for; only they reply,
  each in its own reply, and she can talk to one while another still writes.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed
    And the "Payroll" agent is declared and deployed

  Rule: An agent replies only when the message names it

    @e2e
    Scenario: Only the agent named replies
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      When Marie writes "And over two weeks?" to the "Payroll" agent in that conversation
      Then only the "Payroll" agent replies

  Rule: Marie names an agent only by typing @ in the message box

    @e2e @ui-only @todo
    Scenario: Marie names an agent without leaving the keyboard
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie types "@" in the message box
      And Marie chooses the "Payroll" agent with the arrows and Enter
      And Marie goes on typing "And over two weeks?" and sends it
      Then only the "Payroll" agent replies

    @e2e @ui-only @todo
    Scenario: The list narrows as Marie types
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      When Marie types "@pay" in the message box
      Then she is offered the "Payroll" agent only

    @e2e @ui-only @todo
    Scenario: Marie names an agent in the middle of her message
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And Marie has typed "And over two weeks, " in the message box
      When Marie names the "Payroll" agent by typing @
      And Marie goes on typing "how much is it?" and sends it
      Then only the "Payroll" agent replies

  Rule: The list opened by typing @ offers every agent of the conversation, even when it holds only one

    @e2e @ui-only @todo
    Scenario: Marie finds both agents of her conversation
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie types "@" in the message box
      Then she is offered the "Leave" and "Payroll" agents

    @e2e @ui-only @todo
    Scenario: Marie finds the only agent, next to the one she can add
      Given Marie has a conversation with the "Leave" agent
      When Marie types "@" in the message box
      Then she is offered the "Leave" agent, and the "Payroll" agent to add

  Rule: The name of the agent chosen stays in the message

    @e2e @ui-only @todo
    Scenario: The agent reads its name in the message
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie names the "Payroll" agent by typing @
      And Marie goes on typing "And over two weeks?" and sends it
      Then the "Payroll" agent receives "@Payroll And over two weeks?"

    @e2e @ui-only @todo
    Scenario: Marie erases the name of an agent she had chosen
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      And Marie has named the "Leave" and "Payroll" agents by typing @
      When Marie erases "@Leave" from her message
      And Marie goes on typing "And over two weeks?" and sends it
      Then only the "Payroll" agent replies

  Rule: The next message starts with the agents the last one named

    @e2e @ui-only @todo
    Scenario: Marie goes on with the same agent without naming it again
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And Marie has named the "Payroll" agent alone in her last message, and it has replied
      When Marie goes on typing "And next year?" and sends it
      Then the "Payroll" agent receives "@Payroll And next year?"
      And only the "Payroll" agent replies

    @e2e @ui-only @todo
    Scenario: Marie turns to another agent
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And Marie has named the "Payroll" agent alone in her last message, and it has replied
      When Marie erases "@Payroll" from her message
      And Marie names the "Leave" agent by typing @
      And Marie goes on typing "And next year?" and sends it
      Then only the "Leave" agent replies

    @e2e @ui-only @todo
    Scenario: What Marie typed during the reply is left as it is
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And Marie has named the "Payroll" agent alone in her last message, and it is still replying
      And Marie has typed "And next year?" in the message box
      When the "Payroll" agent finishes its reply
      Then the message box holds "And next year?"

  @ADR-28
  Rule: The full name of an agent typed after @ names it, chosen in the list or not

    @e2e @ui-only @todo
    Scenario: Marie types the whole name by hand
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie types "@Payroll And over two weeks?" without choosing in the list, and sends it
      Then only the "Payroll" agent replies

    @e2e @ui-only @todo
    Scenario: Typing the whole name of an agent that is busy does not name it
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the "Payroll" agent is writing its reply
      When Marie types "@Payroll And over two weeks?" in the message box
      Then she cannot send her message

  @ADR-28
  Rule: Among several agents, a message that names none is not sent

    @todo
    Scenario: The chat refuses a message that names no agent, wherever it comes from
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      When Marie writes "@Pay And over two weeks?" in that conversation
      Then she is told her message names no agent
      And her message is not kept in the conversation

    @e2e @ui-only @todo
    Scenario: Marie can send once she has chosen an agent
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie names the "Payroll" agent by typing @
      And Marie goes on typing "And over two weeks?"
      Then she can send her message

    @e2e @ui-only @todo
    Scenario: The start of a name is not enough
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie types "@Pay And over two weeks?" in the message box
      Then she cannot send her message, neither with the button nor with Enter

    @e2e @ui-only @todo
    Scenario: Marie erases the only agent her message names
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      And Marie has named the "Payroll" agent by typing @
      When Marie erases "@Payroll" from her message
      And Marie goes on typing "And over two weeks?"
      Then she cannot send her message

    @e2e @ui-only @todo
    Scenario: The only agent of a conversation needs no @
      Given Marie has a conversation with the "Leave" agent
      When Marie types "And next year?" in the message box
      Then she can send her message

  Rule: The only agent of a conversation replies without being named

    Scenario: Marie writes to the only agent without naming it
      Given Marie has a conversation with the "Leave" agent
      When Marie writes "And next year?" in that conversation
      Then the "Leave" agent receives the earlier messages of the conversation with the new one

  Rule: Each agent named writes its own reply, under its own name

    @e2e
    Scenario: Two agents named reply side by side
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      When Marie writes "How much does a week of unpaid leave cost me?" to the "Leave" and "Payroll" agents in that conversation
      Then the "Leave" and "Payroll" agents each reply under their own name
      And the two replies keep the order in which Marie named the agents

  Rule: Marie can write to an agent while another one replies

    Scenario: Marie asks Leave while Payroll still writes
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the "Payroll" agent is writing its reply
      When Marie writes "How many days do I have left?" to the "Leave" agent in that conversation
      Then the "Leave" agent replies
      And the "Payroll" agent goes on writing its reply

  Rule: An agent still writing its reply cannot be named

    Scenario: Marie names an agent that is busy
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the "Payroll" agent is writing its reply
      When Marie writes "And over two weeks?" to the "Payroll" agent in that conversation
      Then she is told the "Payroll" agent is busy
      And the "Payroll" agent goes on writing its reply

    @e2e @ui-only @todo
    Scenario: An agent that is busy is shown after @ but cannot be chosen
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the "Payroll" agent is writing its reply
      When Marie types "@" in the message box
      Then she sees the "Payroll" agent in the list but cannot choose it
