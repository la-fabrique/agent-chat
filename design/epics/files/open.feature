Feature: Open a file of the conversation
  The files Marie sent stay under her message; she opens them again, also after she leaves.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: The files stay in the conversation with their message

    @e2e
    Scenario: Marie finds the file when she comes back
      Given Marie has sent the file "certificate.pdf" to the "Leave" agent
      When Marie reopens that conversation
      Then she sees the file "certificate.pdf" under her message

    @e2e
    Scenario: Marie opens a file she sent
      Given Marie has sent the file "certificate.pdf" to the "Leave" agent
      When she opens the file "certificate.pdf" of the conversation
      Then she gets the file "certificate.pdf" as she sent it

    Scenario: Nobody else opens Marie's file
      Given Marie has sent the file "certificate.pdf" to the "Leave" agent
      When Jean tries to open the file "certificate.pdf" of that conversation
      Then the file is unknown to Jean
