Feature: See the other apps
  At the bottom of the menu, Marie sees links to the company's other apps that concern her. The company offers the
  "Intranet" to everyone and the "HR portal" to the "hr" group.

  Rule: A link meant for some groups is shown only to their members

    @e2e
    Scenario: Marie, in HR, sees the HR portal
      When Marie is signed in to the chat
      Then she sees the other apps "Intranet" and "HR portal"

    Scenario: Jean, in finance, does not see the HR portal
      When Jean signs in to the chat
      Then he sees the other app "Intranet" only

  Rule: A link meant for no group in particular is shown to everyone

    Scenario: Paul, in no group, sees the intranet
      When Paul signs in to the chat
      Then he sees the other app "Intranet" only

  Rule: A link is shown in the person's language

    @e2e @ui-only
    Scenario: Marie sees the link in French
      When Marie's chat is in French
      Then she sees the other apps "Intranet" and "Portail RH"
