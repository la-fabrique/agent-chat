Feature: Choose the theme of the chat
  Marie reads the chat in a light or a dark theme. It follows her browser's setting, unless she chooses otherwise.

  Background:
    Given Marie is signed in to the chat

  Rule: The chat follows the light or dark setting of Marie's browser until she chooses a theme

    @e2e @ui-only
    Scenario: The chat turns dark with Marie's browser
      Given Marie's browser is set to light
      And the chat is light
      When Marie's browser turns to dark
      Then the chat is dark

  Rule: The theme Marie chooses wins over her browser's setting

    @e2e @ui-only
    Scenario: Marie chooses the dark theme
      Given Marie's browser is set to light
      When Marie chooses the "Dark" theme
      Then the chat is dark

    @e2e @ui-only
    Scenario: Marie chooses the light theme
      Given Marie's browser is set to dark
      When Marie chooses the "Light" theme
      Then the chat is light

    @e2e @ui-only
    Scenario: Marie goes back to her browser's setting
      Given Marie's browser is set to light
      And Marie has chosen the "Dark" theme
      When Marie chooses the "System" theme
      Then the chat is light

    @e2e @ui-only
    Scenario: Marie chooses the theme with the keyboard, in French
      Given Marie's browser is set to light
      And Marie's chat is in French
      When Marie chooses the "Sombre" theme with the keyboard
      Then the chat is dark

  Rule: The theme Marie chooses is kept in her browser

    @e2e @ui-only
    Scenario: The chat is dark as soon as it loads
      Given Marie's browser is set to light
      And Marie has chosen the "Dark" theme
      When Marie loads the chat again
      Then the chat is dark before its first screen shows

    @e2e @ui-only
    Scenario: Marie finds her theme after signing in again
      Given Marie's browser is set to light
      And Marie has chosen the "Dark" theme
      When Marie comes back to the chat in a later session
      Then the chat is dark
