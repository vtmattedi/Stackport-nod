# Stackport-selfhosted-agents

Independent self-hosted agent deployments for [Stackport](https://github.com/vtmattedi/Stackport). Each top-level Compose file is a separate deployment, not a combined stack.

| Agent | Compose file | Documentation | HTTP target |
| --- | --- | --- | --- |
| Nod | [nod.compose.yml](nod.compose.yml) | [Stackport-nod](Stackport-nod/README.md) | server:4310 |
| Hermes Agent | [hermes.compose.yml](hermes.compose.yml) | [Stackport-hermes](Stackport-hermes/README.md) | hermes:9119 |

Create one Stackport project per agent, select its Compose file explicitly, and configure its own root `.env` using the corresponding example in the agent directory. The root `.env.example` is a combined discovery template; only configure values for the selected deployment. Stackport terminates HTTPS. No CI workflow is maintained in this repository; follow each agent's manual validation instructions.
