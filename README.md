# n8n-nodes-tokenomat

This is an [n8n](https://n8n.io) community node for [Tokenomat](https://tokenomat.ai/?utm_source=n8n&utm_medium=node).

Tokenomat is a pay-as-you-go API gateway: one API key and one prepaid USD balance for Claude, GPT and Gemini text
models, plus image and speech generation and speech recognition. Text models are billed at the developers' list prices. There is no
subscription.

The package adds two nodes and one credential to n8n:

- **Tokenomat**: message a model, list models, generate images and speech, transcribe audio, read generation results.
- **Tokenomat Chat Model**: a chat model for the **AI Agent** and other AI nodes.
- **Tokenomat API** credential: your API key. The gateway address is filled in for you.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) ·
[Tokenomat Chat Model](#tokenomat-chat-model) · [Example workflows](#example-workflows) ·
[Compatibility](#compatibility) · [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n
community nodes documentation.

1. In n8n, open **Settings → Community nodes**.
2. Select **Install**.
3. Enter `n8n-nodes-tokenomat` as the npm package name.
4. Agree to the risks of using community nodes and select **Install**.

After the installation, search for **Tokenomat** in the nodes panel.

## Credentials

1. Create an account at [tokenomat.ai](https://tokenomat.ai/?utm_source=n8n&utm_medium=node) and top up the balance.
2. Create an API key on the [API keys page](https://tokenomat.ai/profile/keys?utm_source=n8n&utm_medium=node). The
   key starts with `tm_live_`.
3. In n8n, create a **Tokenomat API** credential and paste the key into **API Key**.

| Field | Value |
|---|---|
| API Key | Your `tm_live_…` key |
| Base URL | `https://api.tokenomat.ai/v1` (default, used for text models) |
| Media URL | `https://tokenomat.ai/api/media` (default, used for images and speech) |

Keep the default addresses. When you save the credential, n8n tests the key with a free request to the models list.

You can limit a key in your Tokenomat account: a total budget, a daily cap and a list of allowed models. The limits
apply to every workflow that uses the key. The model list in the node shows the whole catalog; a model that the key
does not allow is refused when the request is sent.

## Operations

### Text

| Operation | What it does |
|---|---|
| Message a Model | Sends one or more messages to a Claude, GPT or Gemini model and returns the answer. |

- **Model**: choose from the list loaded from your account, or enter a model ID such as `claude-haiku-5-5`.
- **Messages**: one or more messages with the role User, Assistant or System.
- **Simplify**: on by default. Returns `content`, `role`, `finish_reason`, `model`, `id` and `usage` (token
  counts). Turn it off for the full Chat Completions response.
- **Options**: Maximum Number of Tokens, Sampling Temperature, Top P.

### Model

| Operation | What it does |
|---|---|
| Get Many | Lists the text models of the Tokenomat catalog, strongest first (the arena.ai WebDev order used on tokenomat.ai). Free. |

Prices per 1M tokens are on the [models page](https://tokenomat.ai/models?utm_source=n8n&utm_medium=node).

### Image

| Operation | What it does |
|---|---|
| Generate | Creates an image from a text prompt, optionally with reference images. |

- **Model**, **Prompt**, **Aspect Ratio**, **Resolution**.
- **Wait for Completion**: on by default. The node waits until the image is ready, usually 10 to 60 seconds. Turn it
  off to get the job ID at once.
- **Download Image**: on by default. The image is put into a binary field (`data`). When it is off, the output
  contains links that are valid for 24 hours.
- **Options**: Negative Prompt, Output Format, Reference Images, Seed, Idempotency Key, Maximum Wait Time.

The output includes `job_id`, `status`, `cost_charged_usd`, `balance_available_usd`, `files` and `url`. If the image
is not ready within the maximum wait time, the item is returned with the status `processing`; read it later with
**Generation → Get**. A generation that does not complete is not charged.

### Limits and retries

- An account can start 10 image and speech generations a minute. Above it Tokenomat answers 429 before anything is
  held; the node waits 20 seconds and sends the request again, up to three times.
- When **Idempotency Key** is empty, the node sends a key of its own made of the execution, the node, the run and the
  item. With **Retry On Fail**, the retry gets the generation that was already started instead of a second charge. A
  new execution gets new keys. Set your own key to deduplicate across executions, for example
  `{{ $json.orderId }}-cover`.
- Checking the status and downloading the file survive short network errors. If they still fail, the error names the
  job ID, so the paid result can be read with **Generation → Get**.

### Speech

| Operation | What it does |
|---|---|
| Generate | Turns text into natural speech and returns a WAV or MP3 file. |

- **Model**:

  | Model | File | Price | Voices |
  |---|---|---|---|
  | Gemini 3.8 Flash TTS (default) | WAV | $0.003 per started 200 characters until 2026-12-31, $0.006 from 2027-01-01 (Google's list price doubles) | 30 voices, 130+ languages, style direction |
  | Eleven v4 Turbo | MP3 | $0.004 per started 100 characters ($0.04 per 1,000) | ElevenLabs voices from the list or a voice ID of your own |

- **Text**: Gemini 3.8 Flash TTS takes up to 8,000 bytes in UTF-8 together with the style, about 8,000 Latin or 4,000
  Cyrillic characters, and inline tags such as `[whispers]`. Eleven v4 Turbo takes up to 5,000 characters.
- **Voice**: for Gemini, one of 30 voices. For Eleven, a voice from the list or **Custom Voice ID** with any
  ElevenLabs voice ID (20 letters and digits). Sarah is an ElevenLabs default voice that ElevenLabs retires after
  2026-12-31; the other listed voices do not expire.
- **Download Audio**: on by default. The audio is put into a binary field (`data`).
- **Options**: Style (direction for the voice) and Language — Gemini only; Idempotency Key.

### Audio

| Operation | What it does |
|---|---|
| Transcribe | Turns speech in an audio or video file from a binary field into text. |

- **Input Binary Field**: the field with the file, `data` by default (for example, the output of **Read/Write Files
  from Disk** or **HTTP Request**).
- **Model**: `scribe_v3` by default.
- **Options**: Language (ISO-639-1 code such as `en`; empty — detected automatically), Response Format (JSON, Text,
  Verbose JSON with timed segments, SRT or VTT subtitles).

The request goes to the gateway (`Base URL` of the credential) as OpenAI-compatible
`POST /v1/audio/transcriptions`. The output is the answer of the gateway; for Text, SRT and VTT it is `{ "text": … }`.

### Generation

| Operation | What it does |
|---|---|
| Get | Returns the status, the cost and fresh file links of an image, speech or video generation. Free. |
| Get Many | Lists the recent generations of your account, with filters by type, status and date. Free. |

Generated files are kept for 30 days. File links are valid for 24 hours; **Get** returns fresh links. Turn on
**Download File** in **Get** to put the first file of a completed generation into a binary field.

## Tokenomat Chat Model

Connect **Tokenomat Chat Model** to the **Chat Model** input of an **AI Agent**, a **Basic LLM Chain** or another
AI node.

- **Model**: choose from the list or enter a model ID.
- **Options → API**: `Automatic` by default. GPT models are called through the Responses API, Claude and Gemini
  models through Chat Completions, so no switch is needed. AI Agent tool calls through this node were tested with
  Claude Haiku 5.5 and GPT-6 Luna.
- **Options**: Maximum Number of Tokens, Sampling Temperature, Top P, Timeout, Max Retries.

The **Tokenomat** node itself can also be attached to the **Tool** input of an AI Agent, so the agent can, for
example, generate an image or list the models.

## Example workflows

Ready-to-import workflows are in the [`examples`](./examples) folder:

- [`message-a-model.json`](./examples/message-a-model.json): list the models and send one message.
- [`ai-agent-with-tokenomat-chat-model.json`](./examples/ai-agent-with-tokenomat-chat-model.json): an AI Agent with
  the Tokenomat Chat Model and a calculator tool.
- [`generate-an-image.json`](./examples/generate-an-image.json): generate an image and get it as a binary file.

In n8n, open a new workflow, select **Import from File** and choose a file. Then select your **Tokenomat API**
credential in the Tokenomat nodes.

## Billing

- Requests are paid from the prepaid balance of your Tokenomat account. Top up on the
  [billing page](https://tokenomat.ai/profile/billing?utm_source=n8n&utm_medium=node).
- Text models are billed by tokens at the developers' list prices. `usage` in the output shows the token counts.
- Images are billed per generation, speech by the length of the text, transcription by the length of the audio. The price is held when a job starts and
  charged when it completes. A generation that does not complete is not charged.
- **Model → Get Many**, **Generation → Get** and **Generation → Get Many** are free.

## Compatibility

- Tested with n8n 2.50.8 (self-hosted, Node.js 24).
- The Tokenomat Chat Model node uses the n8n AI Node SDK (`@n8n/ai-node-sdk`), which n8n provides. It needs an n8n
  version that includes this SDK.
- The package has no runtime dependencies.

## Resources

- [Tokenomat n8n guide](https://tokenomat.ai/docs/n8n?utm_source=n8n&utm_medium=node)
- [Models and prices](https://tokenomat.ai/models?utm_source=n8n&utm_medium=node)
- [Service status](https://tokenomat.ai/status?utm_source=n8n&utm_medium=node)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- Support: [support@tokenomat.ai](mailto:support@tokenomat.ai)

## License

[MIT](./LICENSE)
