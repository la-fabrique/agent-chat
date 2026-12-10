Feature: See the other apps
  At the bottom of the menu, Marie sees links to the company's other apps that concern her.

  Background:
    Given the company offers the link "Intranet" to everyone
    And the company offers the link "HR portal" to the "hr" group

  Rule: A link meant for some groups is shown only to their members

    @todo @e2e
    Scenario: Marie, in HR, sees the HR portal
      When Marie is signed in to the chat
      Then she sees the other apps "Intranet" and "HR portal"

    @todo
    Scenario: Jean, in finance, does not see the HR portal
      When Jean signs in to the chat
      Then he sees the other app "Intranet" only

  Rule: A link meant for no group in particular is shown to everyone

    @todo
    Scenario: Paul, in no group, sees the intranet
      When Paul signs in to the chat
      Then he sees the other app "Intranet" only

  Rule: A link meant for an empty list of groups is refused

    @todo
    Scenario: The chat does not start with a link meant for nobody
      Given the company offers the link "Purchasing" to an empty list of groups
      When the chat starts
      Then it refuses to start and names the link "Purchasing"

  Rule: A link is shown in the person's language

    @todo @e2e @ui-only
    Scenario: Marie sees the link in French
      Given the chat translates the link "HR portal" in French as "Portail RH"
      When Marie is signed in to the chat in French
      Then she sees the other app "Portail RH"

    @todo @e2e @ui-only
    Scenario: Without a translation, Marie sees the link's default name
      Given the chat has no French translation for the link "HR portal"
      When Marie is signed in to the chat in French
      Then she sees the other app "HR portal"

  Rule: Without any link for the person, the menu shows no other apps

    @todo @e2e
    Scenario: Marie sees no other apps when the company offers none
      Given the company offers no link
      When Marie is signed in to the chat
      Then she sees no other apps in the menu
