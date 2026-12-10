package access

import (
	"context"
	"fmt"
	"strings"

	"github.com/agentregistry-dev/agentregistry/pkg/api/v1alpha1"

	"github.com/deka/ai-chat/agent-registry/internal/agentauth"
)

// GroupsAnnotation names the Keycloak groups an agent is meant for, separated by commas; without it, the agent is
// meant for everyone.
const GroupsAnnotation = agentauth.Prefix + "groups"

// CheckGroups is a Prepare hook for agents. It stores the groups without blanks, so that the visibility filters compare
// them as they are; an annotation naming no group is refused rather than read as "everyone" or "no one".
func CheckGroups(_ context.Context, obj v1alpha1.Object) error {
	metadata := obj.GetMetadata()
	declared, found := metadata.Annotations[GroupsAnnotation]
	if !found {
		return nil
	}
	groups := groupsOf(declared)
	if len(groups) == 0 {
		return fmt.Errorf("%s must name at least one group", GroupsAnnotation)
	}
	metadata.Annotations[GroupsAnnotation] = strings.Join(groups, ",")
	return nil
}

func groupsOf(declared string) []string {
	var groups []string
	for _, group := range strings.Split(declared, ",") {
		if trimmed := strings.TrimSpace(group); trimmed != "" {
			groups = append(groups, trimmed)
		}
	}
	return groups
}
