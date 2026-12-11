Feature: Search my conversations
  Marie types a word above the list of her conversations; the list keeps only those that mention it, in their title or
  in their messages, the latest first.

  Background:
    Given the "Leave" agent is declared and deployed

  Rule: A conversation is found by a word of its title or of its messages

    @e2e
    Scenario: Marie finds a conversation by its title
      Given Marie has a conversation titled "When does my payslip come?"
      When Marie searches her conversations for "payslip"
      Then she sees that conversation

    Scenario: Marie finds a conversation by the title she gave it
      Given Marie has a conversation titled "How many days of leave do I have left?"
      And Marie has renamed it "Payslip of November"
      When Marie searches her conversations for "November"
      Then she sees that conversation

    Scenario: Marie finds a conversation by a later message
      Given Marie has a conversation titled "How many days of leave do I have left?"
      And Marie writes "And when does my payslip come?" in that conversation
      When Marie searches her conversations for "payslip"
      Then she sees that conversation

    Scenario: Marie finds a conversation by the agent's reply
      Given Marie has a conversation with the "Leave" agent
      When Marie searches her conversations for "all is well"
      Then she sees that conversation

    Scenario: Upper and lower case do not matter
      Given Marie has a conversation titled "When does my payslip come?"
      When Marie searches her conversations for "PAYSLIP"
      Then she sees that conversation

    Scenario: A conversation that does not mention the word is left out
      Given Marie has a conversation titled "How many days of leave do I have left?"
      When Marie searches her conversations for "payslip"
      Then she does not see that conversation

  Rule: Each person searches only their own conversations

    Scenario: Jean does not find Marie's conversation
      Given Marie has a conversation titled "When does my payslip come?"
      When Jean searches their conversations for "payslip"
      Then Jean does not see Marie's conversation

  Rule: Archived conversations are not searched

    Scenario: Marie does not find an archived conversation
      Given Marie has archived a conversation with the "Leave" agent
      When Marie searches her conversations for "days of leave"
      Then she does not see that conversation

  Rule: The agent's opening message is not searched

    Scenario: Marie does not find a conversation by the opening message
      Given Marie was greeted by the "Leave" agent
      And Marie writes "And when does my payslip come?" in that conversation
      When Marie searches her conversations for "Greet the user"
      Then she does not see that conversation
