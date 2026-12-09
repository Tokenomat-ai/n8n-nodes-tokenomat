# Design notes

Why the package looks the way it does, and which n8n rules each decision follows. Checked on 8 December 2026.

## Goal

Make Tokenomat discoverable inside n8n (node search, the n8n integrations pages) and remove the manual setup that
the current guide needs: an OpenAI credential with a custom Base URL and a per-model "Use Responses API" switch
(`https://tokenomat.ai/docs/n8n`).

## The n8n rules that shaped the design

| Rule | Source | What it means here |
|---|---|---|
| Package name starts with `n8n-nodes-` or `@scope/n8n-nodes-`; keyword `n8n-community-node-package`; nodes and credentials listed in the `n8n` field of `package.json` | [Submit community nodes](https://docs.n8n.io/connect/create-nodes/deploy-your-node/submit-community-nodes/) | Package `n8n-nodes-tokenomat` (the name was free on npm on 8 December 2026). |
| Start from the `n8n-node` CLI scaffold; its linter must pass | [Using the n8n-node tool](https://docs.n8n.io/connect/create-nodes/build-your-node/using-the-n8n-node-tool/), [Verification guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/verification-guidelines/) | The project files (`eslint.config.mjs`, `tsconfig.json`, `.prettierrc.js`, GitHub workflows, scripts) are the files of the `@n8n/node-cli` 1.4.4 templates. `n8n.strict` is `true`, so the default lint configuration required for n8n Cloud cannot be relaxed. |
| No runtime dependencies | Verification guidelines; lint rule `no-runtime-dependencies` | `dependencies` is empty. Only `n8n-workflow` and `@n8n/ai-node-sdk` are used, both as peer dependencies provided by n8n (lint rule `valid-peer-dependencies` allows exactly these two). |
| No access to environment variables or the file system; restricted globals and imports | Verification guidelines; lint rules `no-restricted-globals`, `no-restricted-imports` | All settings come from the credential and node parameters. Waiting for an image uses `sleep` from `n8n-workflow`, not `setTimeout`. |
| One package integrates one third-party service | Verification guidelines, "Node types" | The package talks only to Tokenomat: the gateway (`api.tokenomat.ai/v1`) and the media API (`tokenomat.ai/api/media`). |
| Use the vendor's REST API; MCP JSON-RPC clients are not allowed | Lint rule `no-mcp-protocol-client` in `@n8n/eslint-plugin-community-nodes` ("If the vendor has no REST API, the package is not currently eligible for verification") | Balance, usage and prices were MCP tools only until 8 December 2026; read-only REST endpoints now exist (`tokenomat.ai/api/v1/account`, `/api/v1/models/prices`, `/api/v1/media/models`). They are **not** in the node yet. See [Not included](#not-included-and-why). |
| MIT license, public GitHub repository that matches the npm `repository` field, README with usage and authentication | Verification guidelines, "Package source" and "Documentation" | `LICENSE`, `README.md`, `repository` set to `https://github.com/Tokenomat-ai/n8n-nodes-tokenomat`. |
| From 1 May 2026: publish from GitHub Actions with an npm provenance statement; local publishes are not accepted for verification | Submit community nodes; Verification guidelines | `.github/workflows/publish.yml` from the scaffold: a version tag starts `npm run release`, which in CI lints, builds and runs `npm publish` with provenance. 0.1.0 was published locally before the workflow was set up; every version from 0.1.1 comes from the workflow. See [Releases](#releases). |
| English only; UX guidelines (Resource and Operation pattern, Title Case labels, "Get Many", "Simplify", placeholders that start with "e.g.") | Verification guidelines; [UX guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/ux-guidelines/) | Followed in every parameter. The model picker is a Resource Locator with "From List" as the default mode. |
| n8n may reject nodes that compete with its paid features | Submit community nodes | Not applicable: n8n ships many model-provider nodes; this one adds a provider. |

## Are AI sub-nodes (a Chat Model for the AI Agent) allowed?

Short answer: there is an official path for them since the n8n AI Node SDK, and the package uses it. Explicit
acceptance for **verified** nodes is not written in the docs, so it stays a review risk.

Evidence for:

- `@n8n/ai-node-sdk` ("Public SDK for building AI nodes in n8n … chat model and memory nodes without LangChain
  dependencies") is declared as a **peer dependency**, so the package keeps zero runtime dependencies.
- `@n8n/node-cli` 1.4.4 ships the scaffold template "OpenAI compatible chat model node"
  (`programmatic/ai/model-openai-compatible`) with `"strict": true`, `"aiNodeSdkVersion": 1` and the peer
  dependency `@n8n/ai-node-sdk`. Strict mode is the mode "required for n8n Cloud verification" (node-cli README).
- The lint rules of the Cloud configuration know AI nodes: `ai-node-package-json` checks `n8n.aiNodeSdkVersion`,
  `valid-peer-dependencies` allows the SDK, `valid-node-categories` lists the AI subcategory `Language Models`.

Evidence against / open:

- The SDK README still says "Preview: this package is in preview. The API may change without notice."
- An older README of the SDK (0.3.0) said AI nodes were not yet accepted for verification; the sentence is gone
  from the current README, and the verification guidelines page does not mention AI nodes at all.
- Community nodes that import LangChain packages directly are rejected by the Cloud scanner
  ([forum thread, April 2026](https://community.n8n.io/t/community-node-invoking-langchain-sub-nodes-can-it-work/285508)).
  This package does not import LangChain.

Decision: ship **Tokenomat Chat Model** built on `supplyModel` from the SDK. It lives in its own folder
(`nodes/LmChatTokenomat`). If the reviewers do not accept AI sub-nodes yet, remove its line from `n8n.nodes`, the
`@n8n/ai-node-sdk` peer dependency and `n8n.aiNodeSdkVersion`, and resubmit; the regular node does not depend on it.

## What is in the package

### Credential: Tokenomat API

- **API Key** (password field), **Base URL** (default `https://api.tokenomat.ai/v1`), **Media URL** (default
  `https://tokenomat.ai/api/media`). Two addresses because text models and media generation are served from
  different hosts.
- Authentication: `Authorization: Bearer <key>` added by the credential (`authenticate`), never by node code.
- Credential test: `GET {Base URL}/models`. It is free and answers `401` for a wrong key.
- Model order (since 0.1.3): `GET /models` returns IDs alphabetically; the node orders them by `MODEL_RANK` in
  `shared/models.ts` (arena.ai WebDev, published 2026-11-18, the order of the price table on tokenomat.ai), strongest
  first, unknown IDs after them alphabetically. Update the list together with the catalog.

### Node: Tokenomat (programmatic style)

| Resource | Operation | API call |
|---|---|---|
| Text | Message a Model | `POST {Base URL}/chat/completions` |
| Model | Get Many | `GET {Base URL}/models` |
| Image | Generate | `POST {Media URL}/image`, then `GET {Media URL}/generations/{id}` until the job is done |
| Speech | Generate | `POST {Media URL}/speech` |
| Generation | Get | `GET {Media URL}/generations/{id}` |
| Generation | Get Many | `GET {Media URL}/generations` (pages of 50, cursor `next_before`) |

Decisions:

- **Programmatic, not declarative.** Image generation is two dependent calls with polling, files are downloaded
  into binary fields, and errors are rewritten with the text of the API. The declarative style cannot express this.
- **Chat Completions for every text model** in Message a Model. All catalog models accept it for plain messages
  (checked live with Claude, GPT and Gemini models). The output limit is sent as `max_completion_tokens` for GPT models and
  `max_tokens` for the others.
- **Model picker** is a Resource Locator: "From List" loads `GET /models` with the user's key (the whole text catalog;
  the key's allowed models are enforced when a request is sent), "ID" accepts any model ID.
- **Simplify** (on by default) returns `content`, `role`, `finish_reason`, `model`, `id` and `usage` reduced to the
  token counters that every model reports (`prompt_tokens`, `completion_tokens`, `total_tokens`, `cached_tokens`,
  `reasoning_tokens`).
- **Image and speech models are static option lists**: the media catalog was an MCP tool only when the node was
  written; `GET /api/v1/media/models` exists since 8 December 2026 and can replace the lists in a later version. A
  model that is not in the list can be entered with an expression.
- **Retries that never charge twice** (0.1.2): image and speech requests carry an idempotency key. When the user sets
  none, the node builds one from the execution ID, the node ID, `$runIndex` and the item index, so **Retry On Fail**
  (same run) gets the generation that was already started, while a new execution starts a new one. A replayed key
  whose generation failed is replaced by a fresh key: a failed generation is not charged. A 429 from the media rate
  limit (10 a minute) is waited out, 20 seconds up to three times; status polls and downloads retry short network and
  5xx errors; an error after the start names the job ID.
- **One image per call.** Batches (`number_of_images > 1`) need a quote-and-confirm round trip; a loop in n8n does
  the same without it.
- **Still processing after the wait** returns the item with `status: "processing"` and the `job_id` instead of
  stopping the workflow, so the money already held is not orphaned; Generation → Get reads the result later.
- **`next_step` is removed** from media answers: it is an instruction for chat agents that names MCP tools.
- **`usableAsTool: true`**, so the node can also be attached to an AI Agent as a tool.
- Requests carry `User-Agent: n8n n8n-nodes-tokenomat`, so usage statistics of the account can attribute them to
  n8n.

### Node: Tokenomat Chat Model (AI sub-node)

- `supplyModel(this, { type: 'openai', baseUrl, apiKey, model, useResponsesApi, … })`.
- **Options → API** is `Automatic` by default: the Responses API for `gpt-*` models, Chat Completions for the
  others. This is the combination that passed the tool-calling matrix of the n8n guide (20 November 2026): over Chat
  Completions GPT models do not call the agent's tools reliably. The user no longer has to know about the switch.

## Not included, and why

| Feature | Why not | What would unlock it |
|---|---|---|
| Account balance, usage, bill explanation | Were MCP tools only; `GET /api/v1/account` exists since 8 December 2026, usage and bill explanation are still MCP only | Account → Get in a later minor version; a REST usage endpoint |
| Prices in Model → Get Many | `GET /v1/models` returns IDs and vendors, no prices | `GET /api/v1/models/prices` exists since 8 December 2026; a later minor version |
| Live list of image and speech models with prices | The media catalog was an MCP tool only | `GET /api/v1/media/models` exists since 8 December 2026; a later minor version |
| Video generation and video editing | Mandatory quote-and-confirm flow and jobs of 1 to 10+ minutes; kept out of the first version | A later minor version: "Maximum Cost (USD)" parameter that confirms the quote automatically |
| Image editing by `source_generation_id`, two-speaker speech | Kept out of the first version to keep it small | A later minor version |
| Second-opinion tools (`advise`, `consensus`, `review_diff`) | They are built for coding agents; no demand in workflow automation yet | Can be added if users ask |
| Anthropic Messages API | Chat Completions covers the same models for workflow use | — |

## Releases

In CI, `npm run release` (`n8n-node release`) only lints, builds and publishes. Run locally, it starts `release-it`,
which rewrites `CHANGELOG.md` with `auto-changelog`. Releases are therefore made by hand:

1. Set the version in `package.json` and `package-lock.json`, add the entry to `CHANGELOG.md`.
2. `npm run lint` and `npm run build`.
3. Commit, tag `X.Y.Z` (no `v` prefix), push the commit and the tag. The **Publish** workflow publishes the tag with
   provenance through npm Trusted Publishing.

## Verification status (0.1.0, 8 December 2026)

Checked on Windows 10, Node.js 24.11.1, npm 11.6.2, `@n8n/node-cli` 1.4.4, n8n 2.50.8 (the `latest` tag on npm).

| Check | Result |
| --- | --- |
| `npm run build` (`n8n-node build`) | passes |
| `npm run lint` (`n8n-node lint`, strict / Cloud-eligible config) | passes, no warnings |
| `npx @n8n/scan-community-package .` (1.5.0) | `passed`, no findings; `provenance` and `source` are skipped until the package is on npm |
| Load in a real n8n | the packed tarball was placed in `<user folder>/.n8n/nodes` the way n8n installs community packages; both nodes and the credential are registered |
| Credential test | real key: "Connection successful!"; wrong key: "Unauthorized" |
| Model picker | both nodes list the 11 models; the filter works |
| Model → Get Many | 11 items |
| Text → Message a Model | `claude-haiku-5-5`, `gpt-6-luna`, `gemini-4-argon` answer; Simplify on and off |
| Unknown model | the node fails with Tokenomat's message ("Model … is not available"), HTTP 404, code `not_found` |
| Tokenomat Chat Model + AI Agent + tool | `claude-haiku-5-5` through Chat Completions and `gpt-6-luna` through the Responses API both call the calculator and answer |
| Tokenomat node as an agent tool | the agent calls Model → Get Many and answers from its result |
| Image → Generate | `nano-banana-2-lite`, waited for the result, JPEG returned as binary, $0.03 charged |
| Speech → Generate | voice Kore, WAV returned as binary, $0.01 charged |
| Generation → Get Many | returns earlier jobs |

All workflows were executed with `n8n execute --id=<workflow>` against the live API.

Not checked:

- n8n 3.x (distributed as a Docker image only) and n8n Cloud.
- AI Agent tool calls with the Gemini models, and streaming in the chat UI.
- Generation → Get with a job that is still processing, the `maxWaitSeconds` timeout path, reference images.
- The scanner's `provenance` and `source` checks: they need the published package and the public repository.

Changes in 0.1.2 (retries, idempotency keys, Generation → Get download, texts) were checked with build, strict lint
and TypeScript; they were not re-run in a live n8n.

Known limits:

- With GPT models n8n shows an estimated token count for the Chat Model sub-node (the Responses path does not hand
  the reported usage to n8n's token counter). The charge on the Tokenomat side is exact.
- Balance, prices and usage are not in the node yet (see "Not included, and why").
