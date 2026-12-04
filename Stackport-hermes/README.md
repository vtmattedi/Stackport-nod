# Stackport-hermes

Independent deployment of [Nous Research Hermes Agent](https://github.com/NousResearch/hermes-agent) using the official stable Docker image. See [upstream Docker documentation](https://hermes-agent.nousresearch.com/docs/user-guide/docker).

## Stackport deployment

1. Create a separate GitHub project for this repository and select the root `hermes.compose.yml` on the desired branch. Do not deploy this Compose file into the Nod project.
2. Configure the project's root `.env` using this directory's `.env.example`. Set a unique strong password and independent session-signing secret (generate each with `openssl rand -hex 32`). No OIDC or model API keys are required initially. Never commit credentials. Restrict access to a trusted network or VPN; upstream does not recommend password-only authentication for direct public internet exposure. Optionally set `HERMES_IMAGE` to a verified immutable image tag or digest.
3. Pull and deploy. The named volume `hermes-data` stores configuration, credentials, sessions, memory and skills at `/opt/data`. If needed, use the project container terminal to run `hermes setup` for model and messaging configuration.
4. Configure `dashboard.public_url` and `dashboard.trusted_proxies` in the persisted `/opt/data/config.yaml` (see example). Use the exact Stackport nginx IP or a dedicated bounded proxy subnet, not a shared untrusted network or wildcard. Restart Hermes after configuration.
5. Configure Stackport HTTPS ingress to `hermes:9119`. Verify unauthenticated access is rejected, login and logout work, chat works through the proxy, and state survives a restart. The dashboard intentionally refuses non-loopback startup without configured authentication.

No host ports, Docker socket, privileged mode, SSH, or additional database are configured. The external gateway API is not enabled or routed. Hermes runs agent tools inside its own container; do not supply host credentials or treat the container as an audited sandbox.

## Web interface

The built-in dashboard is enabled for initial setup and management. Upstream now recommends the gateway Webapp (port 9120) for new browser-chat deployments; it can be enabled in persisted config using the upstream Docker instructions. Configure its own public URL and trusted proxy, then add the appropriate Stackport ingress. Do not expose either interface without authentication.

## Maintenance

Back up the named volume securely (it contains secrets) with a consistent database snapshot, and retain the Stackport environment settings. Review upstream releases before pulling the mutable stable tag; pin an image digest once tested. Validate locally with `docker compose -f hermes.compose.yml config --quiet` after creating the root .env. Runtime and ingress smoke tests are required before public use.
