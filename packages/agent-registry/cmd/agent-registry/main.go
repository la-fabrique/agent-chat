// The agent registry of the chat: agentregistry, started with the extensions it needs and nothing else.
// Its configuration (database, address…) is read by agentregistry itself from its environment variables.
package main

import (
	"context"
	"log/slog"
	"net"
	"os"
	"time"

	"github.com/agentregistry-dev/agentregistry/pkg/api/v1alpha1"
	"github.com/agentregistry-dev/agentregistry/pkg/registry"
	"github.com/agentregistry-dev/agentregistry/pkg/types"

	"github.com/deka/ai-chat/agent-registry/internal/agentauth"
	"github.com/deka/ai-chat/agent-registry/internal/external"
	"github.com/deka/ai-chat/agent-registry/internal/opening"
)

func main() {
	// The runtime image has no shell nor curl: the container healthcheck calls the binary itself.
	if len(os.Args) > 2 && os.Args[1] == "healthcheck" {
		if _, err := net.DialTimeout("tcp", os.Args[2], 2*time.Second); err != nil {
			slog.Error("healthcheck failed", "error", err)
			os.Exit(1)
		}
		return
	}
	adapter := external.New()
	err := registry.App(context.Background(), types.AppOptions{
		DeploymentAdapters: map[string]types.DeploymentAdapter{adapter.Type(): adapter},
		Prepares:           map[string]types.Prepare{v1alpha1.KindAgent: allOf(agentauth.Check, opening.Check)},
	})
	if err != nil {
		slog.Error("failed to start the agent registry", "error", err)
		os.Exit(1)
	}
}

// allOf runs the checks of an agent in order: the first refusal wins.
func allOf(checks ...types.Prepare) types.Prepare {
	return func(ctx context.Context, obj v1alpha1.Object) error {
		for _, check := range checks {
			if err := check(ctx, obj); err != nil {
				return err
			}
		}
		return nil
	}
}
