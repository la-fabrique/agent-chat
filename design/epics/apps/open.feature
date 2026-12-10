Feature: Open another app
  Marie opens one of the company's other apps from the menu, in a new tab or in the chat's tab.

  Background:
    Given Marie is signed in to the chat
    And the company offers the link "Intranet" to everyone
    And the company offers the link "HR portal" to the "hr" group, in a new tab

  Rule: A link opens in a new tab or in the chat's tab, as the company set it

    @todo @e2e @ui-only
    Scenario: Marie opens the HR portal in a new tab
      When Marie opens the other app "HR portal"
      Then the HR portal opens in a new tab
      And the chat stays open in its tab

    @todo @e2e @ui-only
    Scenario: Marie opens the intranet in the chat's tab
      When Marie opens the other app "Intranet"
      Then the intranet replaces the chat in its tab
