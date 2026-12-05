# Declare your agent

Make your agent appear in Agent Chat, take it out for a while, or remove it. Fields and refusals:
[agent declaration](../reference/declaration.md).

Before you start: your agent answers [the contract](../reference/agent-contract.md) at an address Agent Chat's API
reaches, and its [auth mode](../reference/declaration.md#auth-modes) is set up.

## Declare

1. Write the `Runtime`, `Agent` and `Deployment` documents in one file, `leave.yaml`
   ([example](../reference/declaration.md)).
2. Send them to the registry:

   ```bash
   curl -H 'content-type: application/yaml' --data-binary @leave.yaml https://<registry>/v0/apply
   ```

3. Check that no document comes back `"status":"failed"`, then that the deployment is ready:

   ```bash
   curl https://<registry>/v0/deployments
   ```

   The `leave` deployment has a `Ready` condition with `"status":"True"`, and its `status.runtime.endpoint` is the
   address Agent Chat calls.

The agent shows up in the list of agents at the next refresh.

## Take it out for a while

Send the `Deployment` alone to the same address with `DELETE`:

```bash
curl -X DELETE -H 'content-type: application/yaml' --data-binary @leave-deployment.yaml https://<registry>/v0/apply
```

The agent leaves the list at once; a person who writes to it reads "this agent is no longer available". Its
conversations stay. Send the `Deployment` again to bring it back.

## Remove it

`DELETE` the `Deployment`, then the `Agent`. With a fixed token, also delete `agent-tokens/<agent>` from the vault.
