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

    @e2e @ui-only
    Scenario: Marie names an agent without leaving the keyboard
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie types "@" in the message box
      And Marie chooses the "Payroll" agent with the arrows and Enter
      And Marie goes on typing "And over two weeks?" and sends it
      Then only the "Payroll" agent replies

    @e2e @ui-only
    Scenario: The list narrows as Marie types
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie types "@pay" in the message box
      Then she is offered the "Payroll" agent only

    @e2e @ui-only
    Scenario: Marie names an agent in the middle of her message
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And Marie has typed "And over two weeks, " in the message box
      When Marie names the "Payroll" agent by typing @
      And Marie goes on typing "how much is it?" and sends it
      Then only the "Payroll" agent replies

  Rule: The list opened by typing @ offers the agents of the conversation when Marie talks with several

    @e2e @ui-only
    Scenario: Marie finds both agents of her conversation
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie types "@" in the message box
      Then she is offered the "Leave" and "Payroll" agents

    @e2e @ui-only
    Scenario: The only agent is not offered, since it needs no name
      Given Marie has a conversation with the "Leave" agent
      When Marie types "@" in the message box
      Then she is offered the "Payroll" agent to add, but not the "Leave" agent

    @e2e @ui-only
    Scenario: The only agent is offered once Marie chose another one
      Given Marie has a conversation with the "Leave" agent
      When Marie types "@pay" in the message box
      And Marie chooses to add the "Payroll" agent
      And Marie types "@" in the message box
      Then she is offered the "Leave" agent, but not the "Payroll" agent

  Rule: The list opened by typing @ leaves out the agents the message already names

    @e2e @ui-only
    Scenario: An agent already named is not offered again
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      And Marie has named the "Payroll" agent by typing @
      When Marie types "@" in the message box
      Then she is offered the "Leave" agent, but not the "Payroll" agent

  Rule: The name of the agent chosen stays in the message

    @e2e @ui-only
    Scenario: The agent reads its name in the message
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie names the "Payroll" agent by typing @
      And Marie goes on typing "And over two weeks?" and sends it
      Then the "Payroll" agent receives "@Payroll And over two weeks?"

    @e2e @ui-only
    Scenario: Marie erases the name of an agent she had chosen
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      And Marie has named the "Leave" and "Payroll" agents by typing @
      When Marie erases "@Leave" from her message
      And Marie goes on typing "And over two weeks?" and sends it
      Then only the "Payroll" agent replies

  Rule: The name of an agent the message goes to stands out in the colour of that agent

    @e2e @ui-only
    Scenario: Marie sees whom her message goes to as she types
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie types "@Payroll And over two weeks?" in the message box
      Then "@Payroll" stands out in the message box in the colour of the "Payroll" agent

    @e2e @ui-only
    Scenario: The start of a name does not stand out
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie types "@Pay And over two weeks?" in the message box
      Then no name stands out in the message box

    @e2e @ui-only
    Scenario: The names still stand out once the message is sent
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      When Marie writes "How much is a week?" to the "Leave" and "Payroll" agents in that conversation
      Then "@Payroll" stands out in her message in the colour of the "Payroll" agent

  Rule: Erasing a letter of an agent's name erases the whole name

    @e2e @ui-only
    Scenario: Marie removes an agent with one key
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And Marie has typed "@Leave And over two weeks, @Payroll" in the message box
      When Marie erases one letter
      Then the message box holds "@Leave And over two weeks, "

    @e2e @ui-only
    Scenario: Marie erases a letter in the middle of the name
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And Marie has typed "@Payroll And over two weeks?" in the message box
      When Marie erases one letter after "@Pay"
      Then the message box holds " And over two weeks?"

    @e2e @ui-only
    Scenario: The start of a name is erased letter by letter
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And Marie has typed "@Pay" in the message box
      When Marie erases one letter
      Then the message box holds "@Pa"

  Rule: A click on the name of an agent in the message box shows who it is, and lets Marie remove it

    @e2e @ui-only
    Scenario: Marie checks who the agent is
      Given the "Expenses" agent is declared and deployed with the description "Pays back what you spent for work."
      And Marie has a conversation with the "Leave" and "Expenses" agents
      And Marie has typed "@Expenses And over two weeks?" in the message box
      When Marie clicks "@Expenses" in the message box
      Then she sees the "Expenses" agent described as "Pays back what you spent for work."

    @e2e @ui-only
    Scenario: Marie removes the agent from her message
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And Marie has typed "@Leave And over two weeks, @Payroll how much?" in the message box
      When Marie clicks "@Payroll" in the message box
      And Marie removes the "Payroll" agent from her message
      Then the message box holds "@Leave And over two weeks, how much?"

  Rule: The next message starts with the agents the last one named

    @e2e @ui-only
    Scenario: Marie goes on with the same agent without naming it again
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And Marie has named the "Payroll" agent alone in her last message, and it has replied
      When Marie goes on typing "And next year?" and sends it
      Then the "Payroll" agent receives "@Payroll And next year?"
      And only the "Payroll" agent replies

    @e2e @ui-only
    Scenario: Marie turns to another agent
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And Marie has named the "Payroll" agent alone in her last message, and it has replied
      When Marie erases "@Payroll" from her message
      And Marie names the "Leave" agent by typing @
      And Marie goes on typing "And next year?" and sends it
      Then only the "Leave" agent replies

    @e2e @ui-only
    Scenario: What Marie typed during the reply is left as it is
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And Marie has named the "Payroll" agent alone in her last message, and it is still replying
      And Marie has typed "And next year?" in the message box
      When the "Payroll" agent finishes its reply
      Then the message box holds "And next year?"

  @ADR-29
  Rule: The full name of an agent typed after @ names it, chosen in the list or not

    @e2e @ui-only
    Scenario: Marie types the whole name by hand
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie types "@Payroll And over two weeks?" without choosing in the list, and sends it
      Then only the "Payroll" agent replies

    @e2e @ui-only
    Scenario: Typing the whole name of an agent that is busy does not name it
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the "Payroll" agent is writing its reply
      When Marie types "@Payroll And over two weeks?" in the message box
      Then she cannot send her message

  @ADR-29
  Rule: Among several agents, a message that names none is not sent

   
    Scenario: The chat refuses a message that names no agent, wherever it comes from
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      When Marie writes "@Pay And over two weeks?" in that conversation
      Then she is told her message names no agent
      And her message is not kept in the conversation

    @e2e @ui-only
    Scenario: Marie can send once she has chosen an agent
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie names the "Payroll" agent by typing @
      And Marie goes on typing "And over two weeks?"
      Then she can send her message

    @e2e @ui-only
    Scenario: The start of a name is not enough
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      When Marie types "@Pay And over two weeks?" in the message box
      Then she cannot send her message, neither with the button nor with Enter

    @e2e @ui-only
    Scenario: Marie erases the only agent her message names
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the message box is empty
      And Marie has named the "Payroll" agent by typing @
      When Marie erases "@Payroll" from her message
      And Marie goes on typing "And over two weeks?"
      Then she cannot send her message

    @e2e @ui-only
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

    @e2e @ui-only
    Scenario: An agent that is busy is shown after @ but cannot be chosen
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the "Payroll" agent is writing its reply
      When Marie types "@" in the message box
      Then she sees the "Payroll" agent in the list but cannot choose it

    @e2e @ui-only
    Scenario: Marie names an agent that is free and one that is busy
      Given Marie has a conversation with the "Leave" and "Payroll" agents
      And the "Payroll" agent is writing its reply
      When Marie types "@Leave @Payroll compare both options" in the message box
      Then she is told the "Payroll" agent is still writing its reply
      And she can send her message
