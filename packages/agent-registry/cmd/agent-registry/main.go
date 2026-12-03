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
		Prepares:           map[string]types.Prepare{v1alpha1.KindAgent: agentauth.Check},
	})
	if err != nil {
		slog.Error("failed to start the agent registry", "error", err)
		os.Exit(1)
	}
}
