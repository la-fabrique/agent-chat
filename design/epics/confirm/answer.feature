Feature: Answer an agent's question
  Marie answers the agent's question with one click; the agent goes on with what it was doing.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: Marie's answer goes back to the agent, which goes on with its reply

    @e2e
    Scenario: Marie confirms and the agent goes on
      Given the "Leave" agent has asked Marie "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"
      When Marie answers "Confirm"
      Then the "Leave" agent receives the answer "Confirm"
      And the "Leave" agent goes on with its reply

   
    Scenario: Marie cancels and the agent goes on
      Given the "Leave" agent has asked Marie "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"
      When Marie answers "Cancel"
      Then the "Leave" agent receives the answer "Cancel"
      And the "Leave" agent goes on with its reply

    @e2e
    Scenario: The agent fails in the reply to Marie's answer
      Given the "Leave" agent has asked Marie "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel", then written on
      When Marie answers "Confirm"
      Then she sees that the agent failed in the reply to her answer

  Rule: An answer the agent never received leaves the question waiting

    @e2e
    Scenario: Marie can answer again when the agent did not get her answer
      Given the "Leave" agent has asked Marie "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"
      And the "Leave" agent can no longer be reached
      When Marie answers "Confirm"
      Then Marie sees the question "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"

  Rule: Once Marie has answered, the reply that follows cannot be asked again

    @e2e
    Scenario: No new reply once Marie has answered
      Given Marie has answered "Confirm" to the question of the "Leave" agent
      Then Marie cannot ask for a new reply to her last message

  Rule: Marie answers a question only once

    @e2e
    Scenario: An answered question offers no more choices
      Given the "Leave" agent has asked Marie "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"
      When Marie answers "Confirm"
      Then Marie can no longer answer the question

   
    Scenario: A second answer is refused
      Given Marie has answered "Confirm" to the question of the "Leave" agent
      When Marie answers "Cancel"
      Then she is told the question is already answered

   
    Scenario: An answer outside the offered choices is refused
      Given the "Leave" agent has asked Marie "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"
      When Marie answers "Maybe"
      Then she is told the answer is not one of the choices

  Rule: A question left unanswered is closed when Marie writes again to its agent

   
    Scenario: Marie writes instead of answering
      Given the "Leave" agent has asked Marie "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"
      When Marie writes "Actually, the week of the 19th" in that conversation
      Then the "Leave" agent is told Marie did not answer its question
      And Marie can no longer answer the question

    @todo
    Scenario: Writing to another agent leaves the question waiting
      Given the "Payroll" agent is declared and deployed
      And the "Leave" agent has asked Marie "Book leave from Dec 12 to Dec 16?" in a conversation with the "Leave" and "Payroll" agents
      When Marie writes "How much would that week cost me?" to the "Payroll" agent in that conversation
      Then Marie sees the question "Book leave from Dec 12 to Dec 16?" with the choices "Confirm" and "Cancel"
      And the "Payroll" agent replies

  @ADR-3
  Rule: The question and Marie's answer stay in the conversation

    @e2e
    Scenario: Marie finds the question and her answer when she comes back
      Given Marie has answered "Confirm" to the question of the "Leave" agent
      When Marie reopens that conversation
      Then Marie sees the question "Book leave from Dec 12 to Dec 16?" with her answer "Confirm"
