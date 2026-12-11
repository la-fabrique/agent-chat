// Package agentauth checks the annotations through which an agent declares how the chat authenticates to it,
// so that a mistake is refused when the agent is declared rather than discovered when someone chats with it.
package agentauth

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"unicode"

	"github.com/agentregistry-dev/agentregistry/pkg/api/v1alpha1"
)

const (
	// Prefix of every annotation the chat reads on an agent.
	Prefix             = "la-fabrique.github.io/"
	AuthAnnotation     = Prefix + "auth"
	AudienceAnnotation = Prefix + "audience"
	// Audience of the person's token the chat sends beside its own authentication, whatever the mode.
	PersonAudienceAnnotation = Prefix + "person-audience"
	// The former prefix is refused rather than ignored: an agent declared with it would be called without a token.
	formerPrefix = "ai-build.dev/"
)

// Scopes of the platform itself: a person's token exchanged for one of them would let the agent act on the registry or
// the vault in that person's name.
var platformScopes = []string{"agent-registry", "openbao"}

// Check is a Prepare hook for agents: it runs after the registry's own validation, before the agent is stored.
func Check(_ context.Context, obj v1alpha1.Object) error {
	annotations := obj.GetMetadata().Annotations
	for key := range annotations {
		if strings.HasPrefix(key, formerPrefix) {
			return fmt.Errorf("%s is no longer read: use %s%s", key, Prefix, strings.TrimPrefix(key, formerPrefix))
		}
	}
	if err := checkPersonAudience(annotations); err != nil {
		return err
	}
	mode, declared := annotations[AuthAnnotation]
	audience := strings.TrimSpace(annotations[AudienceAnnotation])
	switch {
	case !declared:
		if audience != "" {
			return fmt.Errorf("%s is only allowed with %s: oidc", AudienceAnnotation, AuthAnnotation)
		}
		return nil
	case mode == "oidc":
		if audience == "" {
			return fmt.Errorf("%s: oidc requires %s", AuthAnnotation, AudienceAnnotation)
		}
		return nil
	case mode == "static":
		if audience != "" {
			return fmt.Errorf("%s is only allowed with %s: oidc", AudienceAnnotation, AuthAnnotation)
		}
		return nil
	default:
		return fmt.Errorf("%s must be oidc or static, got %q", AuthAnnotation, mode)
	}
}

// The chat requests the audience as a single OAuth scope: a space would turn it into several.
func checkPersonAudience(annotations map[string]string) error {
	audience, declared := annotations[PersonAudienceAnnotation]
	if declared && (audience == "" || strings.ContainsFunc(audience, unicode.IsSpace)) {
		return fmt.Errorf("%s must be a single audience, got %q", PersonAudienceAnnotation, audience)
	}
	if slices.Contains(platformScopes, audience) {
		return fmt.Errorf("%s cannot be %q: it is reserved to the platform", PersonAudienceAnnotation, audience)
	}
	return nil
}
