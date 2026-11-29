# Stackport-nod

Experimental deployment wrapper for [Nod](https://github.com/n8n-io/nod), pinned to upstream commit [231e89bc4c25](https://github.com/n8n-io/nod/tree/231e89bc4c25a66a2ee3df50100a6faa5acd1693). No fork of the application source; the three application images are built from pinned remote Git contexts. The managed Compose preserves upstream data volumes, health checks, resource limits and workspace network isolation.

## Important security boundary

Stackport prohibits mounting the host Docker socket. Nod requires its restricted Docker exec/inspect proxy to operate browser and workspace containers. The managed Compose deliberately contains **no Docker socket, privileged container, host ports, or Caddy**. A separate, explicitly installed host-admin broker runs upstream's pinned proxy on the private project control network only. Its Docker socket access is effectively host administrator access if the broker is compromised; this is not a security boundary against hostile workloads. Do not run this on a sensitive shared production VPS without assessing that risk. Prefer an isolated test VPS. No change to Stackport's validator is required or proposed.

This is a bootstrap, not a validated production integration. The broker is outside Stackport lifecycle management; the first deployment may report unhealthy until the broker is installed. Do not expose the runtime, database, browser or workspace, or share the control network.

## Deploy

1. Create a GitHub-backed project in Stackport: repository `vtmattedi/Stackport-nod`, branch `main`, Compose `docker-compose.yml`. Use the normal single deployment, not multi-branch mode (Nod uses explicit container names).
2. Add root `.env` using Stackport's env manager. Set `NOD_PUBLIC_URL` to your intended HTTPS origin (e.g. `https://nod.mattediworks.com`); generate distinct secret values on a trusted terminal:
   - `NOD_AUTH_TOKEN`: `openssl rand -hex 32`
   - `NOD_VAULT_KEY`: `openssl rand -base64 32`
   - `NOD_POSTGRES_PASSWORD`: `openssl rand -hex 32`
   - Optional values are in `.env.example`. Do not set `COMPOSE_PROJECT_NAME`; Stackport controls it. Never commit real secrets or rotate the vault key without a migration plan.
3. Deploy. The build may take substantial CPU, RAM and disk space; upstream recommends starting with 2 CPU cores, 8 GB RAM, and 50 GB storage. Do not enable automatic deploy until the first smoke test succeeds.
4. On the VPS, identify the actual Compose project name (not the display name) with `docker ps -a --filter label=com.docker.compose.service=workspace --format '{{.Names}} {{.Label "com.docker.compose.project"}}'`. From a trusted checkout of this wrapper on the host, run `sudo sh scripts/install-runtime.sh <actual-compose-project-name>` after the control network, browser and workspace containers exist. If initial deployment is unhealthy, inspect logs; restart/redeploy through Stackport after attaching the broker if necessary.
5. Add an HTTPS domain route in Stackport to `server:4310`; ensure DNS points to the VPS and SSL is issued. Keep public ingress off until the broker and application are healthy. Use upstream authentication token to sign in. The upstream container health check calls authenticated `/api/health`, so leave the unauthenticated Stackport HTTP health monitor disabled initially.
6. Smoke test: login, configure a model, run a harmless workspace command (e.g. `pwd`), open a harmless browser page, and verify restart/persistence. Check container health and logs in Stackport; on host check `docker logs nod-runtime-<project>`. Inspect networking and ensure broker port 2375 is not published.

## Lifecycle and data

The broker is not part of the managed project. Before deleting/recreating the project or its control network, explicitly remove the matching broker with `sudo docker rm -f nod-runtime-<project>`. Reinstall after the new network and targets exist. A normal project restart that preserves the control network should retain connectivity; verify it. A broker upgrade requires review of the upstream pin, proxy checksum and Compose changes. Never expose Docker TCP directly or disable the Stackport policy.

Back up the five named volumes (`server-data`, `postgres-data`, `workspace-data`, `workspace-tools`, `browser-data`), including a consistent PostgreSQL dump/snapshot and the root env secrets, particularly `NOD_VAULT_KEY`. Stackport deployment rollback is not database rollback.

## Validation

Before production, on a Docker-enabled test machine, create a disposable local `.env` using the example and non-production secrets, then run:

```sh
docker compose --profile '*' config --quiet
docker compose build
sh -n scripts/install-runtime.sh
```

Test Stackport's actual resolved Compose validator and the full deployment; neither the build nor the live smoke test has been run in preparing this scaffold.

Upstream application code and Compose configuration: Apache-2.0, n8n-io/nod. See [upstream license](https://github.com/n8n-io/nod/blob/231e89bc4c25a66a2ee3df50100a6faa5acd1693/LICENSE).
