Feature: Attach files to a message
  Marie adds files to her message, with a button or by dropping them on the conversation, before she sends it.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: Marie attaches one or more files to a message

    @e2e
    Scenario: Marie attaches a file with the button
      When Marie attaches the file "certificate.pdf" and writes "Please record this" to the "Leave" agent
      Then she sees the file "certificate.pdf" under her message
      And the "Leave" agent replies in a new conversation

    @e2e
    Scenario: Marie drops files on the conversation
      When Marie drops the files "certificate.pdf" and "scan.png" and writes "Please record this" to the "Leave" agent
      Then she sees the files "certificate.pdf" and "scan.png" under her message

    Scenario: Marie sends a file without text
      When Marie attaches the file "certificate.pdf" and writes nothing to the "Leave" agent
      Then the "Leave" agent replies in a new conversation

    @e2e
    Scenario: Marie removes a file before sending
      Given Marie has attached the files "certificate.pdf" and "scan.png"
      When she removes the file "scan.png" and writes "Please record this" to the "Leave" agent
      Then she sees the file "certificate.pdf" under her message
      And she does not see the file "scan.png"

  Rule: The chat states the files it accepts

    @e2e
    Scenario: Marie sees what she can attach
      When Marie is about to attach a file
      Then she sees that she can attach up to 5 files, 20 MB in all, as PDF, image, text, CSV or JSON

  Rule: A file the chat does not accept is refused with its reason

    @e2e
    Scenario: A file of a type the chat does not accept
      When Marie attaches the file "setup.exe"
      Then she is told the file "setup.exe" is not of a type the chat accepts
      And the file "setup.exe" is not attached

    Scenario: Files too large together
      When Marie attaches files of 25 MB in all and writes "Please record this" to the "Leave" agent
      Then she is told the files are too large
      And the "Leave" agent receives nothing

    Scenario: Too many files
      When Marie attaches 6 files and writes "Please record this" to the "Leave" agent
      Then she is told she can attach up to 5 files
      And the "Leave" agent receives nothing

    Scenario: A file whose content does not match its type
      When Marie attaches a text file named "certificate.pdf" and writes "Please record this" to the "Leave" agent
      Then she is told the file "certificate.pdf" is not of a type the chat accepts
      And the "Leave" agent receives nothing
