// Package access lets each caller of the registry see only the agents meant for their groups, and lets only a
// publisher change the registry. The caller is the person a Keycloak token designates: the chat asks on their behalf.
package access

import (
	"context"
	"fmt"
	"net/url"
	"slices"
	"strings"

	"github.com/agentregistry-dev/agentregistry/pkg/registry/auth"
	"github.com/coreos/go-oidc/v3/oidc"
)

// PublisherRole is the Keycloak realm role that declares, changes and removes agents, and sees all of them.
const PublisherRole = "agent-publisher"

// Session is the caller a valid token designates.
type Session struct {
	Groups    []string
	Publisher bool
}

// Principal carries no permission of agentregistry's own model: the hooks of this package decide.
func (*Session) Principal() auth.Principal { return auth.Principal{} }

// Authn checks the token presented on every call: signature against Keycloak's keys, issuer, audience and expiry.
type Authn struct {
	verifier *oidc.IDTokenVerifier
}

// NewAuthn reads Keycloak's keys when the first token arrives, so that the registry starts without waiting for it.
func NewAuthn(ctx context.Context, issuer, audience string) *Authn {
	keys := oidc.NewRemoteKeySet(ctx, strings.TrimSuffix(issuer, "/")+"/protocol/openid-connect/certs")
	return &Authn{verifier: oidc.NewVerifier(issuer, keys, &oidc.Config{ClientID: audience})}
}

type claims struct {
	Groups      []string `json:"groups"`
	RealmAccess struct {
		Roles []string `json:"roles"`
	} `json:"realm_access"`
}

func (a *Authn) Authenticate(ctx context.Context, header func(string) string, _ url.Values) (auth.Session, error) {
	token, found := strings.CutPrefix(header("Authorization"), "Bearer ")
	if !found || strings.TrimSpace(token) == "" {
		return nil, auth.ErrUnauthenticated
	}
	verified, err := a.verifier.Verify(ctx, strings.TrimSpace(token))
	if err != nil {
		return nil, fmt.Errorf("token refused: %w", err)
	}
	var c claims
	if err := verified.Claims(&c); err != nil {
		return nil, fmt.Errorf("token claims unreadable: %w", err)
	}
	// A person in no group gets no claim at all.
	groups := c.Groups
	if groups == nil {
		groups = []string{}
	}
	return &Session{Groups: groups, Publisher: slices.Contains(c.RealmAccess.Roles, PublisherRole)}, nil
}

// sessionOf is nil for a call that carries no session of this package.
func sessionOf(ctx context.Context) *Session {
	s, _ := auth.AuthSessionFrom(ctx)
	session, _ := s.(*Session)
	return session
}
