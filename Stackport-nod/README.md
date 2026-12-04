# Stackport-nod

Experimental [Nod](https://github.com/n8n-io/nod) wrapper pinned to [231e89bc4c25](https://github.com/n8n-io/nod/tree/231e89bc4c25a66a2ee3df50100a6faa5acd1693). Deploy the root `nod.compose.yml` with Stackport. No SSH, host Docker socket, nested engine, privileged container, or external broker is needed by this design.

## Runtime adapter (experimental)

Nod's pinned runtime invokes `docker exec -i --user ...` for workspace commands and browser bridges. A small CLI shim in `Stackport-nod/runtime/docker` implements only those exact invocations, routes them through Unix sockets on two project-local named volumes, and streams stdin/stdout/stderr and exit status. It does not expose a Docker HTTP API, create containers, or speak to the host engine. Unknown flags, targets, users and browser commands are rejected. The original Docker binary is not used by the pinned providers; PATH selects the shim.

The two sandbox-local supervisors run as root with only CHOWN, SETUID, SETGID and KILL capabilities (plus DAC_OVERRIDE in the workspace supervisor to enter node-owned mode-0700 directories before dropping identity), launch actual workloads under the original unprivileged identities (node UID/GID 1000 or connected CLI UID 20000–59999 / GID 1002), and keep the upstream workspace egress firewall. Socket directories are root-owned, mode 0750 and group 1003; only the server has supplementary group 1003. The browser worker is launched as node, and the browser filesystem remains read-only except its original mounts and socket volume. No TCP runtime listener or shared runtime network. The root supervisors are a new attack surface and are **not** audited. Do not use for untrusted production data until isolation, cancellation, process cleanup and browser smoke tests pass.

## Deploy or upgrade in Stackport

- Repository: Stackport-selfhosted-agents (formerly Stackport-nod), branch `main`, Compose `nod.compose.yml`.
- Root `.env`: preserve the existing values when upgrading. For a new install, set `NOD_PUBLIC_URL` to your HTTPS origin (e.g. `https://nod.mattediworks.com`); generate distinct `NOD_AUTH_TOKEN` and `NOD_POSTGRES_PASSWORD` with `openssl rand -hex 32`, and `NOD_VAULT_KEY` with `openssl rand -base64 32`. Never commit these values. See this directory's `.env.example`.
- For an existing deployment, retain the same Stackport project and Compose project name, select `nod.compose.yml` after pulling, and deploy the new revision. Use Stackport HTTPS routing to `server:4310`. Leave the unauthenticated HTTP health monitor disabled (upstream container health check uses an authenticated endpoint).
- Do not enable automatic deploy until smoke testing passes. Upstream recommends 2 CPU cores, 8 GB RAM, 50 GB disk.
- Check that all services become healthy. If server still restarts, retrieve server logs: the old 502 was never diagnosed, and may be unrelated to the runtime.
- Smoke test login, model setup, a harmless workspace command, browser navigation, connected CLI isolation, cancellation, and restart/persistence. Verify child processes run without effective capabilities and cannot access either runtime socket or the host/private network. Check stdout/stderr/exit status and large output. Inspect logs for supervisor errors. If a previous experimental host broker was installed, it needs independent admin cleanup; it is not used by this revision.

## Data

Existing five volumes remain unchanged: server-data, postgres-data, workspace-data, workspace-tools, browser-data. The new workspace-exec and browser-exec volumes contain transient Unix sockets; supervisors recreate them on startup. Keep original vault key and PostgreSQL password. Back up the durable volumes plus a consistent database snapshot/dump and secrets. Deployment rollback is not database rollback.

## Validation

Run `node --test Stackport-nod/runtime/protocol.test.mjs` for protocol tests. On a Docker-enabled test machine, with disposable secrets in root .env, run `docker compose -f nod.compose.yml --profile '*' config --quiet`, build and deploy, then run the smoke tests above. The wrapper is an experimental implementation against a pinned upstream contract; a successful parser test does not establish container isolation or production readiness.

Upstream application and Compose configuration: Apache-2.0, n8n-io/nod. See [upstream license](https://github.com/n8n-io/nod/blob/231e89bc4c25a66a2ee3df50100a6faa5acd1693/LICENSE).
