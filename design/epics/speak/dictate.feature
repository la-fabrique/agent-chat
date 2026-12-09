Feature: Dictate a message
  Marie speaks instead of typing: her words appear in the message box as she speaks, and she sends them as an
  ordinary message.

  Background:
    Given Marie is signed in to the chat
    And the "Leave" agent is declared and deployed

  Rule: Marie can dictate her message instead of typing it

    @e2e @ui-only
    Scenario: Marie dictates a message with the microphone
      Given Marie has a conversation with the "Leave" agent
      When Marie turns on the microphone and says "How many days of leave do I have left?"
      And Marie turns off the microphone
      Then the message box holds "How many days of leave do I have left?"

    @e2e @ui-only
    Scenario: Marie refuses the chat access to her microphone
      Given Marie has a conversation with the "Leave" agent
      And Marie refuses the chat access to her microphone
      When Marie turns on the microphone
      Then she is told the chat cannot hear her microphone
      And Marie can write again in the conversation

  Rule: Her words appear in the message box as she speaks

    @e2e @ui-only
    Scenario: The words appear before Marie stops
      Given Marie has a conversation with the "Leave" agent
      When Marie turns on the microphone and starts saying "How many days of leave do I have left?"
      Then she sees the first words in the message box while she is still speaking

  Rule: Marie reads and corrects the dictated text before sending it

    @e2e @ui-only
    Scenario: Dictated text waits for Marie to send it
      Given Marie has a conversation with the "Leave" agent
      When Marie turns on the microphone and says "How many days of leave do I have left?"
      And Marie turns off the microphone
      Then nothing is sent to the "Leave" agent

    @e2e @ui-only
    Scenario: Marie corrects a misheard word before sending
      Given Marie has a conversation with the "Leave" agent
      And Marie has dictated "How many days of leaf do I have left?"
      When Marie corrects it to "How many days of leave do I have left?" and sends it
      Then the "Leave" agent receives "How many days of leave do I have left?"

    @e2e @ui-only
    Scenario: Dictation adds to what Marie already typed
      Given Marie has a conversation with the "Leave" agent
      And Marie has typed "Hello." in the message box
      When Marie turns on the microphone and says "How many days of leave do I have left?"
      And Marie turns off the microphone
      Then the message box holds "Hello. How many days of leave do I have left?"

  Rule: Marie can choose to send her message as soon as she stops dictating

    @e2e @ui-only
    Scenario: The message leaves when Marie turns off the microphone
      Given Marie has chosen to send as soon as she stops dictating
      And Marie has a conversation with the "Leave" agent
      When Marie turns on the microphone and says "How many days of leave do I have left?"
      And Marie turns off the microphone
      Then the "Leave" agent receives "How many days of leave do I have left?"

    @e2e @ui-only
    Scenario: Nothing leaves when Marie said nothing
      Given Marie has chosen to send as soon as she stops dictating
      And Marie has a conversation with the "Leave" agent
      When Marie turns on the microphone and says nothing
      And Marie turns off the microphone
      Then nothing is sent to the "Leave" agent
      And she is told no words were heard

  Rule: Marie's choice to send as soon as she stops follows her account

    @e2e
    Scenario: Marie finds her choice in a later session
      Given Marie has chosen to send as soon as she stops dictating
      When Marie comes back to the chat in a later session
      Then the chat still sends as soon as she stops dictating

    Scenario: Marie finds her choice on another computer
      Given Marie has chosen to send as soon as she stops dictating
      When Marie signs in to the chat from another computer
      Then the chat still sends as soon as she stops dictating

    Scenario: Marie's choice is not Jean's
      Given Marie has chosen to send as soon as she stops dictating
      When Jean signs in to the chat
      Then the chat waits for Jean to send what Jean dictated

  Rule: Dictation follows the language of Marie's browser

    @e2e @ui-only
    Scenario: Marie dictates in French
      Given Marie's browser is in French
      And Marie has a conversation with the "Leave" agent
      When Marie turns on the microphone and says "Combien de jours de congé me reste-t-il ?"
      And Marie turns off the microphone
      Then the message box holds "Combien de jours de congé me reste-t-il ?"

  Rule: The agent receives a dictated message as a written message

    Scenario: The agent cannot tell a dictated message from a typed one
      Given Marie has a conversation with the "Leave" agent
      And Marie has dictated "How many days of leave do I have left?"
      When Marie sends it
      Then the "Leave" agent receives "How many days of leave do I have left?" as a written message

  Rule: Marie always sees when the chat listens to her microphone

    @e2e @ui-only
    Scenario: Marie sees the chat listening
      Given Marie has a conversation with the "Leave" agent
      When Marie turns on the microphone
      Then she sees that the chat is listening

    @e2e @ui-only
    Scenario: The chat stops listening when Marie leaves the conversation
      Given Marie has a conversation with the "Leave" agent
      And Marie has turned on the microphone
      When Marie opens a new conversation with the "Leave" agent
      Then the chat no longer listens to her microphone

  Rule: Marie's voice is recognised on her computer and never leaves it

    @e2e @ui-only
    Scenario: Marie downloads her language before her first dictation
      Given Marie's browser is in French
      And the French speech recognition is not yet on Marie's computer
      And Marie has a conversation with the "Leave" agent
      When Marie turns on the microphone
      Then she is asked to download the French speech recognition to her computer
      And the chat does not listen to her microphone until it is downloaded

    @e2e @ui-only
    Scenario: Marie dictates once her language is downloaded
      Given Marie's browser is in French
      And the French speech recognition is not yet on Marie's computer
      And Marie has a conversation with the "Leave" agent
      When Marie downloads the French speech recognition to her computer
      And Marie turns on the microphone and says "Combien de jours de congé me reste-t-il ?"
      And Marie turns off the microphone
      Then the message box holds "Combien de jours de congé me reste-t-il ?"

  Rule: The chat offers dictation only where Marie's browser can recognise speech on her computer

    @e2e @ui-only
    Scenario: No microphone where the browser cannot recognise speech
      Given Marie's browser cannot recognise speech
      When Marie opens a conversation with the "Leave" agent
      Then she does not see the microphone
      And Marie can write again in the conversation

    @e2e @ui-only
    Scenario: No microphone where the browser recognises speech only through an outside service
      Given Marie's browser can recognise speech only by sending her voice to an outside service
      When Marie opens a conversation with the "Leave" agent
      Then she does not see the microphone
      And Marie can write again in the conversation

    @e2e @ui-only
    Scenario: No microphone where Marie's language cannot be recognised on her computer
      Given Marie's browser is in a language it cannot recognise on her computer
      When Marie opens a conversation with the "Leave" agent
      Then she does not see the microphone
