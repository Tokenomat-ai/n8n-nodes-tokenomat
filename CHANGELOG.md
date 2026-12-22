# Changelog

All notable changes to this package are documented in this file. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## 0.1.5 - 2026-12-23

### Changed

- Model lists: Claude Opus 5.6, Claude Sonnet 5.6 and GPT-6.3 Astra take their places by strength instead of the
  alphabetical tail. The lists themselves still load from your account, so no node update is needed to use a new model.

## 0.1.4 - 2026-12-13

### Added

- Speech → Generate: **Model** — Gemini 3.8 Flash TTS (default, WAV) or Eleven v4 Turbo (MP3). Eleven v4 Turbo has
  its own voice list (ElevenLabs voices, including Sarah and Charlotte) and **Custom Voice ID** for any other
  ElevenLabs voice ID.
- **Audio → Transcribe**: speech to text from a binary field through the gateway's OpenAI-compatible
  `/v1/audio/transcriptions`, model `scribe_v3` by default, with language and response format (JSON, text, verbose
  JSON, SRT, VTT).

### Changed

- Speech → Generate sends the model explicitly. Style and Language apply to Gemini only and are not sent for Eleven
  v4 Turbo. MP3 files are saved with the `.mp3` extension.

## 0.1.3 - 2026-12-09

### Changed

- Model lists (the model picker of both nodes and Model → Get Many) are ordered by strength: the arena.ai WebDev
  leaderboard order used on tokenomat.ai, Claude Fable 5.2 first. Models outside that list follow alphabetically.

## 0.1.2 - 2026-12-08

### Fixed

- Image and speech: a 429 from the media rate limit (10 generations a minute) is waited out, so a list of items no
  longer fails on the eleventh.
- Image and speech: without an Idempotency Key, the node sends a key of its own for the execution, run and item, so
  **Retry On Fail** returns the generation that was already started instead of charging again.
- Image: status checks and downloads retry short network and server errors; an error after the start names the job
  ID, so the paid result can still be read with Generation → Get.
- Errors no longer show hints that name MCP tools.
- Speech: the text limit is 8,000 bytes in UTF-8 together with the style, not 6,000 characters.
- Model → Get Many: described as the text models of the catalog; the key's allowed models are enforced on requests.
- Image: the 9:21 aspect ratio is named as Nano Banana 2.1 only.

### Added

- Generation → Get: **Download File** puts the first file of a completed generation into a binary field.

### Changed

- Generation → Get Many returns rows in the same shape as Get.

## 0.1.1 - 2026-12-08

### Changed

- First version published from GitHub Actions with an npm provenance statement. The code is the same as in 0.1.0.

## 0.1.0 - 2026-12-08

First release.

### Added

- **Tokenomat API** credential: API key, gateway address and media address with defaults, and a credential test
  against the free models list.
- **Tokenomat** node:
  - Text → Message a Model: send messages to a Claude, GPT or Gemini model, with a model list loaded from the account.
  - Model → Get Many: list the text models of the catalog.
  - Image → Generate: create an image, wait for the result and download it into a binary field.
  - Speech → Generate: turn text into speech and download the WAV file into a binary field.
  - Generation → Get and Get Many: read the status, the cost and the file links of generations.
- **Tokenomat Chat Model** node for the AI Agent and other AI nodes, built on the n8n AI Node SDK. GPT models are
  called through the Responses API, Claude and Gemini models through Chat Completions.
- Example workflows in `examples/`.
