package access

import (
	"context"
	"fmt"

	"github.com/agentregistry-dev/agentregistry/pkg/api/v1alpha1"
	"github.com/agentregistry-dev/agentregistry/pkg/registry/database"
	"github.com/agentregistry-dev/agentregistry/pkg/types"
	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5/pgxpool"
)

// visibleAgent is true for an agent row `a` meant for everyone, or for one of the groups in $1.
const visibleAgent = `(a.annotations->>'` + GroupsAnnotation + `' IS NULL
	OR string_to_array(a.annotations->>'` + GroupsAnnotation + `', ',') && $1::text[])`

// targetAgent joins a deployment row `d` to the agent it deploys: the tag it names, or any tag when it names none.
const targetAgent = `a.name = d.spec->'targetRef'->>'name'
	AND a.namespace = COALESCE(NULLIF(d.spec->'targetRef'->>'namespace', ''), d.namespace)
	AND (COALESCE(d.spec->'targetRef'->>'tag', '') = '' OR a.tag = d.spec->'targetRef'->>'tag')
	AND a.deletion_timestamp IS NULL`

var (
	agents      = database.MustNewSchema(database.OSSSchema).Qualify("agents")
	deployments = database.MustNewSchema(database.OSSSchema).Qualify("deployments")

	// The list query reads the deployments table without an alias: the filter names its row by the table name.
	deploymentListFilter = `(spec->'targetRef'->>'kind' IS DISTINCT FROM 'Agent' OR EXISTS (
		SELECT 1 FROM ` + agents + ` a, (SELECT deployments.namespace, deployments.spec) d
		WHERE ` + targetAgent + ` AND ` + visibleAgent + `))`
	agentListFilter = `EXISTS (SELECT 1 FROM (SELECT annotations) a WHERE ` + visibleAgent + `)`

	// NULL when the row does not exist: the registry then answers "not found" by itself.
	agentVisibility = `SELECT bool_or(` + visibleAgent + `) FROM ` + agents + ` a
		WHERE a.namespace = $2 AND a.name = $3 AND ($4 = '' OR a.tag = $4) AND a.deletion_timestamp IS NULL`
	deploymentVisibility = `SELECT bool_or(d.spec->'targetRef'->>'kind' IS DISTINCT FROM 'Agent' OR ` + visibleAgent + `)
		FROM ` + deployments + ` d LEFT JOIN ` + agents + ` a ON ` + targetAgent + `
		WHERE d.namespace = $2 AND d.name = $3`
)

// Rules are the registry's per-kind hooks. A get hook receives only the name of the row, so the rules read the
// registry's own database to know which groups the agent is meant for.
type Rules struct {
	db *pgxpool.Pool
}

func NewRules(db *pgxpool.Pool) *Rules { return &Rules{db: db} }

// Authorizers gate every kind: a publisher does anything; anyone else lists and reads, and reads an agent or its
// deployment only if it is meant for them.
func (r *Rules) Authorizers() map[string]types.Authorizer {
	authorizers := map[string]types.Authorizer{}
	for _, kind := range []string{
		v1alpha1.KindMCPServer, v1alpha1.KindSkill, v1alpha1.KindPlugin, v1alpha1.KindPrompt,
		v1alpha1.KindRuntime, v1alpha1.KindModel, v1alpha1.KindSecret,
	} {
		authorizers[kind] = r.authorizer("")
	}
	authorizers[v1alpha1.KindAgent] = r.authorizer(agentVisibility)
	authorizers[v1alpha1.KindDeployment] = r.authorizer(deploymentVisibility)
	return authorizers
}

// ListFilters hide from a list what the caller may not read.
func (r *Rules) ListFilters() map[string]types.ListFilter {
	return map[string]types.ListFilter{
		v1alpha1.KindAgent:      listFilter(agentListFilter),
		v1alpha1.KindDeployment: listFilter(deploymentListFilter),
	}
}

func (r *Rules) authorizer(visibility string) types.Authorizer {
	return func(ctx context.Context, in types.AuthorizeInput) error {
		session := sessionOf(ctx)
		switch {
		case session == nil:
			return huma.Error401Unauthorized("sign in to use the agent registry")
		case session.Publisher || in.Verb == "list":
			return nil
		case in.Verb != "get":
			return huma.Error403Forbidden("only an agent publisher changes the agent registry")
		case visibility == "":
			return nil
		}
		visible, err := r.visible(ctx, visibility, session, in)
		if err != nil {
			return err
		}
		if !visible {
			return huma.Error404NotFound(fmt.Sprintf("%s %q not found", in.Kind, in.Name))
		}
		return nil
	}
}

func (r *Rules) visible(ctx context.Context, visibility string, session *Session, in types.AuthorizeInput) (bool, error) {
	namespace := in.Namespace
	if namespace == "" {
		namespace = v1alpha1.DefaultNamespace
	}
	args := []any{session.Groups, namespace, in.Name}
	if in.Kind == v1alpha1.KindAgent {
		args = append(args, in.Tag)
	}
	var visible *bool
	if err := r.db.QueryRow(ctx, visibility, args...).Scan(&visible); err != nil {
		return false, fmt.Errorf("read who %s %q is meant for: %w", in.Kind, in.Name, err)
	}
	return visible == nil || *visible, nil
}

func listFilter(filter string) types.ListFilter {
	return func(ctx context.Context, _ types.AuthorizeInput) (string, []any, error) {
		session := sessionOf(ctx)
		switch {
		case session == nil:
			return "", nil, huma.Error401Unauthorized("sign in to use the agent registry")
		case session.Publisher:
			return "", nil, nil
		}
		return filter, []any{session.Groups}, nil
	}
}
