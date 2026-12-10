package access

import (
	"context"
	"errors"
	"net/http"
	"testing"

	"github.com/agentregistry-dev/agentregistry/pkg/api/v1alpha1"
	"github.com/agentregistry-dev/agentregistry/pkg/registry/auth"
	"github.com/agentregistry-dev/agentregistry/pkg/types"
	"github.com/danielgtaylor/huma/v2"
)

// The rules below decide without reading the database: no pool is needed.
var rules = NewRules(nil)

func as(session *Session) context.Context {
	if session == nil {
		return context.Background()
	}
	return auth.AuthSessionTo(context.Background(), session)
}

func statusOf(err error) int {
	var status huma.StatusError
	if errors.As(err, &status) {
		return status.GetStatus()
	}
	return 0
}

func TestAuthorizers(t *testing.T) {
	person := &Session{Groups: []string{"finance"}}
	publisher := &Session{Publisher: true}
	cases := []struct {
		name    string
		session *Session
		kind    string
		verb    string
		status  int
	}{
		{"a person lists agents", person, v1alpha1.KindAgent, "list", 0},
		{"a person reads a runtime", person, v1alpha1.KindRuntime, "get", 0},
		{"a person cannot declare an agent", person, v1alpha1.KindAgent, "apply", http.StatusForbidden},
		{"a person cannot remove a deployment", person, v1alpha1.KindDeployment, "delete", http.StatusForbidden},
		{"a person cannot declare a runtime", person, v1alpha1.KindRuntime, "apply", http.StatusForbidden},
		{"a publisher declares an agent", publisher, v1alpha1.KindAgent, "apply", 0},
		{"a publisher reads any agent", publisher, v1alpha1.KindAgent, "get", 0},
		{"a call without a session is refused", nil, v1alpha1.KindAgent, "list", http.StatusUnauthorized},
	}
	authorizers := rules.Authorizers()
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			err := authorizers[c.kind](as(c.session), types.AuthorizeInput{Verb: c.verb, Kind: c.kind, Name: "payroll"})
			if statusOf(err) != c.status || (c.status == 0 && err != nil) {
				t.Errorf("got %v, want status %d", err, c.status)
			}
		})
	}
}

func TestListFilters(t *testing.T) {
	filters := rules.ListFilters()
	for _, kind := range []string{v1alpha1.KindAgent, v1alpha1.KindDeployment} {
		t.Run(kind+": a publisher sees every row", func(t *testing.T) {
			where, args, err := filters[kind](as(&Session{Publisher: true}), types.AuthorizeInput{Verb: "list", Kind: kind})
			if where != "" || args != nil || err != nil {
				t.Errorf("filtered: %q %v %v", where, args, err)
			}
		})
		t.Run(kind+": a person's groups are the filter's only argument", func(t *testing.T) {
			groups := []string{"hr"}
			where, args, err := filters[kind](as(&Session{Groups: groups}), types.AuthorizeInput{Verb: "list", Kind: kind})
			if where == "" || len(args) != 1 || err != nil {
				t.Fatalf("not filtered: %q %v %v", where, args, err)
			}
			if got, ok := args[0].([]string); !ok || len(got) != 1 || got[0] != "hr" {
				t.Errorf("argument %v", args[0])
			}
		})
	}
}
