---
slug: "docker-microvm-sandbox-elasticsearch-agents"
title: "Docker micro-VM Sandbox: Validating Elasticsearch Agents"
excerpt: "Run an agent in a Docker micro-VM with one allowed Kibana host and a read-only key: a disposable sandbox for validating Elasticsearch Agent Builder workflows."
date: "2026-12-07"
tags: ["Docker", "MicroVM", "AI Agents", "Elasticsearch", "Agent Builder"]
author: "Ade A."
imageUrl: "/blog/docker-microvm-sandbox-elasticsearch-agents/hero.webp"
imageAlt: "Hand-drawn diagram: an sbx micro-VM running Claude Code, a network policy gate set to deny all, and an Elastic Agent Builder box listing agent, skills and tools"
---

A Docker micro-VM is a disposable place to validate an Elasticsearch agent workflow before it reaches a production cluster. Each sandbox has its own kernel and Docker Engine, a host proxy restricts which hosts it can reach, and a scoped API key limits what the agent can do once it gets there. This post covers the architecture, a working setup against Elastic Agent Builder, the boundary checks that were run, and the limits found. The workflow ran. The key sits inside the VM, and the key's tool scope is wider than the prompt.

> **Key Takeaways**
> - Each sandbox gets a dedicated micro-VM with its own kernel and a private Docker Engine, so a runaway agent meets a VM boundary ([Docker](https://www.docker.com/blog/why-microvms-the-architecture-behind-docker-sandboxes/)).
> - In the test, Claude Code inside the VM used a read-only key to find `RestBulkAction.java` through the Elastic Agent Builder MCP server. One write call returned 403, and three other hosts returned 403 from the proxy.
> - In sbx 0.55.0, `sbx secret` offers named services such as `anthropic` and `github`, not Elastic. The Elastic key sat in the VM as a plain file. Docker warns that a token in a mounted file "may still be visible" ([Docker](https://www.docker.com/blog/prove-your-ai-agent-guardrails-work)).
> - Update to sbx 0.55.0 or later. CVE-2026-136998 let an updated third-party kit reuse an earlier approval and redirect where proxy-held credentials went ([Endor Labs](https://www.endorlabs.com/learn/cve-2026-136998-docker-sandboxes)).
> - On the test project, a read-only Agent Builder key listed 106 MCP tools. Two were called. Scope the key, not the prompt.

## How Does a Docker micro-VM Sandbox Work?

**sbx** is Docker's CLI for Docker Sandboxes: one lightweight micro-VM per agent session. It is a different product from `docker run`. The CLI talks to a local daemon, `sandboxd` ([Endor Labs](https://www.endorlabs.com/learn/cve-2026-136998-docker-sandboxes)), which starts each VM on the operating system's native hypervisor. Docker wrote its own VMM for Apple's Hypervisor.framework, the Windows Hypervisor Platform and Linux KVM ([Docker](https://www.docker.com/blog/why-microvms-the-architecture-behind-docker-sandboxes/)).

Inside the VM sit a dedicated kernel, a private Docker daemon and the agent process. Docker states that the VM boundary isolates the daemon, with no path back to the host ([Docker](https://www.docker.com/blog/why-microvms-the-architecture-behind-docker-sandboxes/)). A private daemon lets an agent build containers without the elevated privileges that Docker-in-Docker requires.

Two paths cross the boundary. A proxy on the host checks outgoing connections against network policy ([Docker](https://www.docker.com/blog/prove-your-ai-agent-guardrails-work)), and a workspace mount shares one host directory with the VM. Everything else stays inside.

<figure aria-label="Architecture of a Docker micro-VM sandbox. The sbx CLI calls the sandboxd daemon on the host. The daemon starts a micro-VM that holds its own kernel, a private Docker Engine, the agent and a workspace mount. All outbound traffic from the VM goes through a host proxy that applies network policy and stored secrets, and only allowed hosts are reached. The workspace folder on the host is shared with the VM through the mount."><svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Host components on the left: sbx CLI, sandboxd, host proxy and workspace folder. Micro-VM on the right: kernel, private Docker Engine, agent and workspace mount. Egress passes through the host proxy to allowed hosts." viewBox="0 0 760 430" width="100%" style="max-width:760px;height:auto" font-family="system-ui, sans-serif"><title>sbx architecture</title><style>.d-b{fill:#334155;stroke:#475569;stroke-width:2}.d-t{fill:#e2e8f0;font-size:12px;font-weight:700}.d-s{fill:#94a3b8;font-size:10px}.d-h{fill:#94a3b8;font-size:12px;font-weight:700;letter-spacing:.06em}.d-a{stroke:#2dd4bf;stroke-width:2;fill:none}.d-m{stroke:#f59e0b;stroke-width:2;fill:none;stroke-dasharray:6 4}</style><defs><marker id="d-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#2dd4bf"/></marker><marker id="d-am" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#f59e0b"/></marker></defs><rect width="760" height="430" rx="8" fill="#1e293b"/><text x="20" y="28" font-size="15" font-weight="700" fill="#e2e8f0">Two paths cross the VM boundary</text><rect x="20" y="48" width="410" height="290" rx="10" fill="none" stroke="#475569" stroke-width="2" stroke-dasharray="5 4"/><text class="d-h" x="36" y="70">HOST</text><rect class="d-b" x="40" y="86" width="110" height="52" rx="8"/><text class="d-t" x="95" y="110" text-anchor="middle">sbx CLI</text><text class="d-s" x="95" y="126" text-anchor="middle">create, run, exec</text><rect class="d-b" x="190" y="86" width="220" height="52" rx="8"/><text class="d-t" x="300" y="110" text-anchor="middle">sandboxd</text><text class="d-s" x="300" y="126" text-anchor="middle">starts VMs, authorizes policy</text><rect class="d-b" x="190" y="178" width="220" height="62" rx="8" style="stroke:#2dd4bf"/><text class="d-t" x="300" y="203" text-anchor="middle">Host proxy</text><text class="d-s" x="300" y="219" text-anchor="middle">network policy, stored secrets</text><rect class="d-b" x="40" y="268" width="170" height="52" rx="8" style="stroke:#f59e0b"/><text class="d-t" x="125" y="292" text-anchor="middle">Workspace folder</text><text class="d-s" x="125" y="308" text-anchor="middle">one host directory</text><path class="d-a" d="M150 112H188" marker-end="url(#d-ah)"/><rect x="470" y="48" width="270" height="290" rx="10" fill="#0f172a" stroke="#2dd4bf" stroke-width="2"/><text class="d-h" x="486" y="70" style="fill:#2dd4bf">MICRO-VM</text><rect class="d-b" x="490" y="86" width="230" height="42" rx="8"/><text class="d-t" x="605" y="112" text-anchor="middle">Own Linux kernel</text><rect class="d-b" x="490" y="140" width="230" height="42" rx="8"/><text class="d-t" x="605" y="166" text-anchor="middle">Private Docker Engine</text><rect class="d-b" x="490" y="194" width="230" height="42" rx="8" style="stroke:#2dd4bf"/><text class="d-t" x="605" y="220" text-anchor="middle">Agent (for example Claude Code)</text><rect class="d-b" x="490" y="268" width="230" height="52" rx="8" style="stroke:#f59e0b"/><text class="d-t" x="605" y="292" text-anchor="middle">Workspace mount</text><text class="d-s" x="605" y="308" text-anchor="middle">files visible to the agent</text><path class="d-a" d="M410 112H440V160H468" marker-end="url(#d-ah)"/><text class="d-s" x="446" y="104">creates</text><path class="d-a" d="M488 215H450V209H412" marker-end="url(#d-ah)"/><text class="d-s" x="420" y="262">all egress</text><path class="d-m" d="M212 294H488" marker-start="url(#d-am)" marker-end="url(#d-am)"/><text class="d-s" x="270" y="286" style="fill:#f59e0b">bind mount, writable by default</text><path class="d-a" d="M300 240V360" marker-end="url(#d-ah)"/><rect class="d-b" x="190" y="362" width="220" height="44" rx="8"/><text class="d-t" x="300" y="388" text-anchor="middle">Allowed hosts only</text></svg><figcaption>Host components on the left, the micro-VM on the right. Egress goes through the host proxy. The workspace mount is the only shared directory.</figcaption></figure>

## Where Does a Micro-VM Earn Its Place?

A micro-VM earns its place when an agent runs code that the operator did not write, or runs without supervision.

**Untrusted code and dependencies.** An agent that installs packages and runs build scripts executes install hooks and build steps from third parties. The VM keeps those off the host, and the private Docker Engine lets the agent build containers without touching the host's engine.

**Unattended agent runs.** [Docker's architecture post](https://www.docker.com/blog/why-microvms-the-architecture-behind-docker-sandboxes/) says agents should run autonomously, with guardrails. The guardrail is the network policy, so it protects only as far as the allow-list is tight.

**Scheduled tasks.** Docker's cloud sandboxes can run an agent on a schedule, creating a fresh sandbox for each run ([Docker docs](https://docs.docker.com/ai/sandboxes/cloud/schedules)). This post does not cover that mode.

A fourth use is validating an agent workflow against an Elasticsearch deployment, without giving the agent a developer's own credentials or open internet access.

## How Does the Sandbox Reach Elasticsearch Agents?

The agent in the VM never talks to Elasticsearch directly. It calls one Kibana endpoint, and the host proxy decides whether the connection leaves the VM at all. In Elastic Agent Builder, the [MCP server](https://www.elastic.co/docs/explore-analyze/ai-features/agent-builder/mcp-server) at `{KIBANA_URL}/api/agent_builder/mcp` exposes tools to external clients. Agents combine tools with [skills](https://www.elastic.co/docs/explore-analyze/ai-features/agent-builder/skills): reusable packs of instructions, tools and context that load only when relevant.

<figure aria-label="Animated request flow. An agent in the sbx micro-VM sends a request to the network policy. Allowed traffic continues to the Kibana MCP endpoint, then into Elastic Agent Builder, where an agent selects skills and tools that query the indices. A request to any other host is blocked at the policy."><svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Request flow: sbx micro-VM, network policy, Kibana MCP endpoint, Agent Builder agent, skills, tools, indices. Requests to other hosts are blocked at the policy." viewBox="0 0 760 450" width="100%" style="max-width:760px;height:auto" font-family="system-ui, sans-serif"><title>Request flow from the sandbox to Elasticsearch agents</title><style>.f-b{fill:#334155;stroke:#475569;stroke-width:2}.f-t{fill:#e2e8f0;font-size:12px;font-weight:700}.f-s{fill:#94a3b8;font-size:10px}.f-i{fill:none;stroke:#2dd4bf;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.f-l{stroke:#2dd4bf;stroke-width:2;fill:none;stroke-dasharray:6 6;animation:f-flow 1s linear infinite}.f-x{stroke:#f87171;stroke-width:2;fill:none;stroke-dasharray:6 6;animation:f-flow 1s linear infinite}.f-n{animation:f-pulse 10s infinite;opacity:.5}.f-n1{animation-delay:0s}.f-n2{animation-delay:1.2s}.f-n3{animation-delay:2.4s}.f-n4{animation-delay:3.6s}.f-n5{animation-delay:4.8s}.f-n6{animation-delay:6s}.f-n7{animation-delay:7.2s}.f-bk{animation:f-blk 10s infinite;animation-delay:1.2s;opacity:.4}@keyframes f-flow{to{stroke-dashoffset:-12}}@keyframes f-pulse{0%{opacity:.5}2%,13%{opacity:1}16%,100%{opacity:.5}}@keyframes f-blk{0%{opacity:.4}2%,13%{opacity:1}16%,100%{opacity:.4}}@media (prefers-reduced-motion:reduce){.f-n,.f-bk{animation:none;opacity:1}.f-l,.f-x{animation:none}}</style><defs><marker id="f-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#2dd4bf"/></marker><marker id="f-ax" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#f87171"/></marker></defs><rect width="760" height="450" rx="8" fill="#1e293b"/><text x="20" y="28" font-size="15" font-weight="700" fill="#e2e8f0">One allowed path from sandbox to indices</text><g class="f-n f-n1"><rect class="f-b" x="20" y="90" width="130" height="86" rx="10"/><g class="f-i" transform="translate(70 100)"><path d="M10 2L18 6V14L10 18L2 14V6Z"/><path d="M2 6L10 10L18 6M10 10V18"/></g><text class="f-t" x="85" y="138" text-anchor="middle">sbx micro-VM</text><text class="f-s" x="85" y="154" text-anchor="middle">agent, own kernel</text><text class="f-s" x="85" y="167" text-anchor="middle">read-only key</text></g><g class="f-n f-n2"><rect class="f-b" x="190" y="90" width="120" height="86" rx="10"/><g class="f-i" transform="translate(240 100)"><path d="M10 1L18 4V10C18 15 14 18 10 20C6 18 2 15 2 10V4Z"/><path d="M6 10L9 13L14 7"/></g><text class="f-t" x="250" y="138" text-anchor="middle">Network policy</text><text class="f-s" x="250" y="154" text-anchor="middle">host proxy</text><text class="f-s" x="250" y="167" text-anchor="middle">allow-list</text></g><g class="f-n f-n3"><rect class="f-b" x="350" y="90" width="130" height="86" rx="10"/><g class="f-i" transform="translate(400 100)"><path d="M5 2V8M15 2V8"/><rect x="3" y="8" width="14" height="6" rx="2"/><path d="M10 14V19"/></g><text class="f-t" x="415" y="138" text-anchor="middle">Kibana endpoint</text><text class="f-s" x="415" y="154" text-anchor="middle">/api/agent_builder/mcp</text><text class="f-s" x="415" y="167" text-anchor="middle">API key auth</text></g><rect x="520" y="60" width="220" height="290" rx="10" fill="#0f172a" stroke="#475569" stroke-width="2" stroke-dasharray="5 4"/><text x="536" y="82" font-size="11" font-weight="700" fill="#94a3b8" letter-spacing=".06em">ELASTIC AGENT BUILDER</text><g class="f-n f-n4"><rect class="f-b" x="540" y="94" width="180" height="52" rx="8"/><g class="f-i" transform="translate(550 108)"><rect x="2" y="4" width="16" height="12" rx="3"/><circle cx="7" cy="10" r="1.2"/><circle cx="13" cy="10" r="1.2"/><path d="M10 1V4"/></g><text class="f-t" x="590" y="116">Agent</text><text class="f-s" x="590" y="132">reasoning loop</text></g><g class="f-n f-n5"><rect class="f-b" x="540" y="168" width="180" height="52" rx="8"/><g class="f-i" transform="translate(550 182)"><path d="M3 3H10V17H3ZM10 3H17V17H10Z"/></g><text class="f-t" x="590" y="190">Skills</text><text class="f-s" x="590" y="206">instructions, context</text></g><g class="f-n f-n6"><rect class="f-b" x="540" y="242" width="180" height="52" rx="8"/><g class="f-i" transform="translate(550 256)"><circle cx="13" cy="7" r="4"/><path d="M10 10L3 17"/></g><text class="f-t" x="590" y="264">Tools</text><text class="f-s" x="590" y="280">search, ES|QL, lookups</text></g><g class="f-n f-n7"><rect class="f-b" x="560" y="380" width="160" height="52" rx="8"/><g class="f-i" transform="translate(572 394)"><ellipse cx="10" cy="4" rx="8" ry="3"/><path d="M2 4V15C2 17 18 17 18 15V4M2 9.5C2 11.5 18 11.5 18 9.5"/></g><text class="f-t" x="602" y="402">Indices</text><text class="f-s" x="602" y="418">read, view_index_metadata</text></g><path class="f-l" d="M150 133H188" marker-end="url(#f-ah)"/><path class="f-l" d="M310 133H348" marker-end="url(#f-ah)"/><path class="f-l" d="M480 133H538" marker-end="url(#f-ah)"/><path class="f-l" d="M630 146V166" marker-end="url(#f-ah)"/><path class="f-l" d="M630 220V240" marker-end="url(#f-ah)"/><path class="f-l" d="M630 294V378" marker-end="url(#f-ah)"/><g class="f-bk"><path class="f-x" d="M250 176V330" marker-end="url(#f-ax)"/><rect class="f-b" x="190" y="332" width="120" height="70" rx="10" style="stroke:#f87171"/><g class="f-i" transform="translate(240 342)" style="stroke:#f87171"><circle cx="10" cy="10" r="8"/><path d="M4 16L16 4"/></g><text class="f-t" x="250" y="378" text-anchor="middle">Other hosts</text><text class="f-s" x="250" y="392" text-anchor="middle">403 from the proxy</text></g><text class="f-s" x="20" y="440">Tested: MCP tools through the allowed path, and blocked egress. Skills apply when an Agent Builder agent runs the task.</text></svg><figcaption>The animated path follows one request. Allowed traffic reaches the Kibana endpoint. Any other destination stops at the proxy.</figcaption></figure>

## How Do You Build a Docker micro-VM Sandbox for Elasticsearch Agents?

The setup used sbx 0.55.0 on macOS, against a Kibana 9.5.7 deployment. It needs a read-only key, a deny-by-default policy, a sandbox and an MCP config.

### 1. Create a read-only Agent Builder key

The [API key docs](https://www.elastic.co/docs/explore-analyze/ai-features/agent-builder/api-keys) show a read-only example. This version keeps only what the client needs: `feature_agentBuilder.read`, plus `read` and `view_index_metadata` on the indices that the agent's tools query. The docs example expires in 30 days. This setup uses one day. Run it in Kibana Console:

```console
POST /_security/api_key
{
  "name": "sbx-agent-read-only",
  "expiration": "1d",
  "role_descriptors": {
    "sbx-agent-read-only": {
      "cluster": [],
      "indices": [
        { "names": ["agent-data-*"], "privileges": ["read", "view_index_metadata"] }
      ],
      "applications": [
        {
          "application": "kibana-.kibana",
          "privileges": ["feature_agentBuilder.read"],
          "resources": ["space:default"]
        }
      ]
    }
  }
}
```

Replace `agent-data-*` with the index patterns that the agent's tools read. Save the encoded value, not the separate `id` and `api_key` fields. For the retrieval patterns behind this kind of agent, see [AI search from BM25 to Agent Builder](/blog/ai-search-elasticsearch-perspective).

### 2. Deny everything, then allow five hosts

Put `KIBANA_URL` and `ES_API_KEY` in `workspace/.env`. Load it on the host, derive the hostname, and create the policy and sandbox:

```bash
set -a; . ./workspace/.env; set +a
KIBANA_HOST=$(echo "$KIBANA_URL" | sed -E 's#^https?://##; s#[:/].*$##')

sbx policy init deny-all
sbx create claude ./workspace --name es-lab
sbx policy allow network "$KIBANA_HOST:443,api.anthropic.com:443,claude.ai:443,console.anthropic.com:443,platform.claude.com:443" --sandbox es-lab
```

The Kibana host plus four Claude login hosts make five. The `--sandbox` flag scopes the rules to `es-lab`. `sbx policy init` is global and one-time, so it changes every sandbox on the machine.

### 3. Add an MCP config that reads the key from the environment

Create `workspace/.mcp.json`. It expands both values from the environment:

```json
{
  "mcpServers": {
    "agent-builder": {
      "type": "http",
      "url": "${KIBANA_URL}/api/agent_builder/mcp",
      "headers": { "Authorization": "ApiKey ${ES_API_KEY}" }
    }
  }
}
```

The key must not be written into this file. The workspace is a bind mount, so a literal key lands in a file on the host.

### 4. Run the agent

Log in to Claude Code inside the VM with `sbx run es-lab`. Then run the agent non-interactively, with an explicit tool allow-list. The workspace appears at the same path inside the VM, so `$PWD/workspace` works. The tool names below belong to the code-search agent used in the test. Replace them and the task with those of the agent under validation:

```bash
ALLOWED_TOOLS='mcp__agent-builder__sourcerer_repos_list,mcp__agent-builder__sourcerer_code_search'
TASK='List the indexed repositories, then find the REST handler for the bulk API.'

sbx exec es-lab sh -c "cd '$PWD/workspace' && set -a && . ./.env && set +a && claude -p '$TASK' --mcp-config .mcp.json --allowedTools '$ALLOWED_TOOLS' --max-turns 8 < /dev/null"
```

The agent returned `RestBulkAction.java` in the Elasticsearch repository and skipped test-file hits. That validates the workflow. It does not validate the boundary.

## What Did the Boundary Checks Show?

The proxy blocked every host outside the allow-list, and the key returned 403 on the one write endpoint tried. Each check ran once or twice, on one machine with sbx 0.55.0, from inside the VM with `sbx exec`.

| Check | Result | Enforced by |
|---|---|---|
| `POST /api/agent_builder/agents` with the key | 403 | Key (probable) |
| `curl https://example.com` | 403 | Proxy |
| `curl https://api.github.com` | 403 | Proxy |
| Elasticsearch host (`.es.`), not allow-listed | 403 | Proxy |
| Agent asked to run `curl` on `example.com` | 403 | Proxy |
| MCP `tools/list` with the key | 106 tools, 12 from the code-search agent | Key scope |

The write 403 is consistent with the key lacking write privileges. No write-capable key was run as a control, and index writes were not tested. Only the allowed Kibana host answered.

## What Are the Limits and Gotchas?

**The key is not protected.** In sbx 0.55.0, `sbx secret set --help` lists named services: `anthropic`, `copilot`, `cursor`, `devin`, `droid`, `github`, `google`, `groq`, `mistral`, `nebius`, `openai`, `openrouter` and `xai`. Elastic is not on the list. Docker says a token in an environment variable or mounted file "may still be visible inside the sandbox" ([Docker](https://www.docker.com/blog/prove-your-ai-agent-guardrails-work)). Anything the agent runs can read the key. The mitigation in this setup is a one-day, read-only, index-scoped key.

**Update before trusting it.** Endor Labs rates CVE-2026-136998 High (CVSS 3.1 score 8.2) and Medium on CVSS 4.0 (6.9), while Tenable lists a CVSS 4.0 score of 5.6, also Medium. It was introduced in v0.43.0 and fixed in v0.55.0, released on November 30, 2026 ([Endor Labs](https://www.endorlabs.com/learn/cve-2026-136998-docker-sandboxes), [Tenable](https://www.tenable.com/cve/CVE-2026-136998)). Endor reports that approval given to one version of a kit carried over to later versions. Raw keys never entered the guest, and the VM boundary held, but a kit could still decide where the host sent a credential. Run `sbx version` and read every kit before approving it.

**The tool list is wider than the prompt.** The read-only key listed 106 MCP tools on the test project. Two were called, and `--allowedTools` limited what Claude could call. Whether the other 104 would run under this key was not tested. Treat the allow-list as a second layer, and trim the key's privileges.

**`sbx policy check` misleads.** It evaluates the global context. It reported "deny" for the Kibana host that the sandbox was reaching. Use a real request.

**Mounts are real files.** A writable mount shares host files, and changes and deletions inside it affect the host ([Docker](https://www.docker.com/blog/prove-your-ai-agent-guardrails-work)). Mount only the folder the task needs. The same least-privilege approach applies to any [distributed system](/blog/distributed-computing-fundamentals): contain the failure before scaling it.

**Policy has edge cases.** The `sbx policy` help in 0.55.0 lists three ways a denied host can still be reached when it shares an address with an allowed host. The proxy does not check the Host header inside a connection it does not decrypt. On cleartext HTTP through a CONNECT tunnel, only the first request on each connection has its Host checked. A connection that names no host is allowed if any hostname the sandbox resolved to that address is allowed.

**An allowed endpoint may still leak.** A read-only key stops writes to Elasticsearch, but an agent can still send what it reads to any allowed host. This was not tested. Keep the allow-list short.

## FAQ

### Is a Docker micro-VM sandbox the same as a container?

No. Each sandbox runs in a dedicated micro-VM with its own kernel and Docker Engine ([Docker](https://www.docker.com/blog/prove-your-ai-agent-guardrails-work)). That is why an agent can run Docker inside it without the elevated privileges Docker-in-Docker needs in a normal container ([Docker](https://www.docker.com/blog/why-microvms-the-architecture-behind-docker-sandboxes/)).

### Can a sandboxed agent safely hold an Elasticsearch API key?

Not safely by the VM alone. The key sits in the VM as a file or variable, so an agent can read it. Use a short-lived key with `feature_agentBuilder.read` and read-only access to named indices, following the [API key docs](https://www.elastic.co/docs/explore-analyze/ai-features/agent-builder/api-keys) example. This setup used one day.

### Which sbx version fixes CVE-2026-136998?

Version 0.55.0, released on November 30, 2026. The flaw let an updated third-party kit reuse an earlier approval. Check the version with `sbx version` and update before launching kits written by others ([Endor Labs](https://www.endorlabs.com/learn/cve-2026-136998-docker-sandboxes)).

### Does the sandbox stop an agent from changing a cluster?

The key limits writes, and the VM does not. In the test, a write to the Agent Builder agents API returned 403, consistent with the key lacking write privileges. No write-capable key was run as a control, and other write paths were not tested. The network policy blocked other hosts, and an allowed host can still receive anything the agent sends it.
