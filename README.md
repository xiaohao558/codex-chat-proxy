# codex-chat-proxy

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18-blue.svg)](https://nodejs.org)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-brightgreen.svg)]()

**Use any OpenAI-compatible model with Codex CLI.**

Codex CLI only supports the Responses API (`/v1/responses`). This lightweight proxy converts it to the standard Chat Completions API (`/v1/chat/completions`), so you can use any provider.

[English](#quick-start) | [中文](#快速开始)

---

## Why?

Codex CLI hardcodes `wire_api = "responses"`, which means it only works with OpenAI's Responses API endpoint. If your model provider only supports Chat Completions (most do), Codex throws a 404 error.

This proxy sits between Codex and your API, translating requests in real-time. Zero dependencies, single file, works anywhere Node.js runs.

## Quick Start

### 1. Configure

Edit `config.json`:

```json
{
  "port": 9090,
  "target": "https://your-api-host.com",
  "model": "your-model-name",
  "apiKey": "your-api-key"
}
```

### 2. Start the proxy

**Windows:**
```cmd
start.cmd
```

**Linux / Mac:**
```bash
chmod +x start.sh && ./start.sh
```

### 3. Use Codex

```bash
codex "your prompt"
```

That's it. The proxy handles the rest.

## Auto-start (Optional)

Tired of starting the proxy manually? The install script patches Codex to auto-start it.

**Windows:** `install.cmd`

**Linux / Mac:** `chmod +x install.sh && ./install.sh`

## Supported Providers

Any API that supports OpenAI Chat Completions format works:

| Provider | Example `target` |
|----------|------------------|
| OpenAI | `https://api.openai.com` |
| Alibaba DashScope | `https://dashscope.aliyuncs.com/compatible-mode` |
| DeepSeek | `https://api.deepseek.com` |
| Xiaomi MiMo | `https://token-plan-cn.xiaomimimo.com` |
| Ollama (local) | `http://localhost:11434` |
| vLLM / LiteLLM | `http://your-server:8000` |

## Environment Variables

| Variable | Description |
|----------|-------------|
| `API_KEY` | Overrides `apiKey` in config.json |

## How It Works

```
Codex CLI                    This Proxy                  Your API
    │                            │                          │
    ├── POST /v1/responses ─────►│                          │
    │                            ├── POST /v1/chat/ ───────►│
    │                            │    completions           │
    │                            │◄─── response ────────────┤
    │◄─── SSE stream ────────────┤                          │
```

## File Structure

```
codex-chat-proxy/
├── proxy.mjs       # Proxy server (single file, zero deps)
├── config.json     # Configuration
├── start.cmd       # Windows start script
├── start.sh        # Linux/Mac start script
├── install.cmd     # Windows auto-start installer
├── install.sh      # Linux/Mac auto-start installer
├── LICENSE         # MIT License
└── README.md       # This file
```

## Contributing

Issues and PRs welcome.

## License

[MIT](LICENSE)

---

**If this helped you, give it a star!**

---

# 快速开始

## 为什么需要这个？

Codex CLI 强制使用 Responses API（`/v1/responses`），但大多数模型厂商只支持 Chat Completions API（`/v1/chat/completions`），导致 404 错误。

这个代理自动转换请求格式，零依赖，一个文件搞定。

## 使用方法

1. 编辑 `config.json`，填入你的 API 地址、模型名和密钥
2. 运行 `start.cmd`（Windows）或 `./start.sh`（Linux/Mac）
3. 正常使用 `codex "你的问题"`

## 支持的 API

任何兼容 OpenAI Chat Completions 格式的 API 都能用：OpenAI、阿里云、DeepSeek、小米 MiMo、Ollama、vLLM 等。
