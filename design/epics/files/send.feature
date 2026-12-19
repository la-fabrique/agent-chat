Feature: Send files to the agent
  The agent reads the files with the message they are attached to; later, it is reminded of them by name.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: The agent receives the files with the message they are attached to

    Scenario: The agent gets the file and the message together
      When Marie attaches the file "certificate.pdf" and writes "Please record this" to the "Leave" agent
      Then the "Leave" agent receives "Please record this" with the file "certificate.pdf" as she sent it

    Scenario: The agent gets the files in the order Marie attached them
      When Marie attaches the files "certificate.pdf" and "scan.png" and writes "Please record this" to the "Leave" agent
      Then the "Leave" agent receives the files "certificate.pdf" and "scan.png" in that order

    @todo
    Scenario: Each agent named gets the file
      Given the "Payroll" agent is declared and deployed
      And Marie has a conversation with the "Leave" and "Payroll" agents
      When Marie attaches the file "certificate.pdf" and writes "Please record this" to the "Leave" and "Payroll" agents in that conversation
      Then the "Leave" and "Payroll" agents each receive "Please record this" with the file "certificate.pdf" as she sent it

  Rule: The agent receives a file's content only when it answers the message the file is attached to

    Scenario: A later message reminds the agent of the file by name
      Given Marie has sent the file "certificate.pdf" to the "Leave" agent
      When Marie writes "Is it recorded?" in that conversation
      Then the "Leave" agent receives the earlier messages of the conversation with the new one
      And it is told the file "certificate.pdf" was attached to the earlier message, without its content

    @todo
    Scenario: An agent not named in the message is reminded of the file by name
      Given the "Payroll" agent is declared and deployed
      And Marie has sent the file "certificate.pdf" to the "Leave" agent in a conversation with the "Leave" and "Payroll" agents
      When Marie writes "What does it cost me?" to the "Payroll" agent in that conversation
      Then the "Payroll" agent is told the file "certificate.pdf" was attached to the earlier message, without its content

    Scenario: A new reply to a message with a file gets the file again
      Given Marie has sent the file "certificate.pdf" to the "Leave" agent
      When Marie asks for a new reply to her last message
      Then the "Leave" agent receives the file "certificate.pdf" as she sent it
