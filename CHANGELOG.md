# Changelog

All notable changes to this package are documented in this file. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## 0.1.0 - 2026-12-08

First release.

### Added

- **Tokenomat API** credential: API key, gateway address and media address with defaults, and a credential test
  against the free models list.
- **Tokenomat** node:
  - Text → Message a Model: send messages to a Claude, GPT or Gemini model, with a model list loaded from the account.
  - Model → Get Many: list the text models available to the API key.
  - Image → Generate: create an image, wait for the result and download it into a binary field.
  - Speech → Generate: turn text into speech and download the WAV file into a binary field.
  - Generation → Get and Get Many: read the status, the cost and the file links of generations.
- **Tokenomat Chat Model** node for the AI Agent and other AI nodes, built on the n8n AI Node SDK. GPT models are
  called through the Responses API, Claude and Gemini models through Chat Completions.
- Example workflows in `examples/`.
