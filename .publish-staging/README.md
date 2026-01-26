# Cove

AI coding agent for your terminal.

## Install

### Windows
```powershell
powershell -c "irm bun.sh/install.ps1 | iex"; bun add -g cove-ai; cove
```

### Mac / Linux
```bash
curl -fsSL https://bun.sh/install | bash && ~/.bun/bin/bun add -g cove-ai && ~/.bun/bin/cove
```

## Usage

```bash
cove
```

On first run:
1. Type `/provider` to select a provider and enter your API key
2. Type `/model` to change model (optional)
3. Start chatting!

Supported providers:
- OpenAI
- Anthropic
- Google Gemini
- GLM (Zhipu)
- DeepSeek

Your API key is saved locally to `~/.cove/.env`.

## Requirements

- [Bun](https://bun.sh) runtime (installed automatically by the one-liner above)

## License

AGPL-3.0 — free to use, modify, and distribute. If you build on Cove, your derivative must also be AGPL-3.0.
