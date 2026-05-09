import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(__dirname, "config.json");

let config = {
  port: 9090,
  target: "https://api.openai.com",
  model: "gpt-4o",
  apiKey: "",
};

if (fs.existsSync(configPath)) {
  try {
    const userConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
    config = { ...config, ...userConfig };
  } catch (e) {
    console.warn("Warning: failed to read config.json:", e.message);
  }
}

config.apiKey = process.env.API_KEY || config.apiKey;

if (!config.apiKey) {
  console.error("Error: API key required. Set MIMO_API_KEY env or apiKey in config.json");
  process.exit(1);
}

function convertInputToMessages(input) {
  if (typeof input === "string") return [{ role: "user", content: input }];
  if (Array.isArray(input)) {
    return input.map((item) => {
      if (typeof item === "string") return { role: "user", content: item };
      if (item.type === "message") {
        const text = item.content
          ?.filter((c) => c.type === "input_text" || c.type === "text")
          .map((c) => c.text)
          .join("");
        return { role: item.role, content: text || "" };
      }
      return { role: "user", content: JSON.stringify(item) };
    });
  }
  return [{ role: "user", content: String(input) }];
}

function sse(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

async function handleStreamingResponse(res, data) {
  const model = data.model || config.model;
  const messages = convertInputToMessages(data.input);
  const respId = `resp_${Date.now()}`;

  const chatPayload = { model, messages, max_tokens: data.max_output_tokens || 4096, stream: true };

  const resp = await fetch(`${config.target}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify(chatPayload),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Upstream API ${resp.status}: ${errText}`);
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });

  sse(res, "response.created", {
    type: "response.created",
    response: { id: respId, object: "response", model, output: [], status: "in_progress" },
  });

  sse(res, "response.output_item.added", {
    type: "response.output_item.added",
    output_index: 0,
    item: { type: "message", role: "assistant", content: [] },
  });

  let reasoningIndex = -1;
  let textIndex = -1;
  let reasoningText = "";
  let outputText = "";
  let buffer = "";

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const payload = line.slice(6).trim();
      if (payload === "[DONE]") continue;

      let chunk;
      try { chunk = JSON.parse(payload); } catch { continue; }
      const delta = chunk.choices?.[0]?.delta;
      if (!delta) continue;

      if (delta.reasoning_content) {
        if (reasoningIndex === -1) {
          reasoningIndex = 0;
          sse(res, "response.content_part.added", {
            type: "response.content_part.added", output_index: 0, content_index: 0,
            part: { type: "reasoning", summary: [], text: "" },
          });
        }
        reasoningText += delta.reasoning_content;
        sse(res, "response.reasoning_summary_text.delta", {
          type: "response.reasoning_summary_text.delta", output_index: 0, content_index: 0,
          delta: delta.reasoning_content,
        });
      }

      if (delta.content) {
        if (textIndex === -1) {
          if (reasoningIndex !== -1) {
            sse(res, "response.content_part.done", {
              type: "response.content_part.done", output_index: 0, content_index: 0,
            });
          }
          textIndex = reasoningIndex === -1 ? 0 : 1;
          sse(res, "response.content_part.added", {
            type: "response.content_part.added", output_index: 0, content_index: textIndex,
            part: { type: "output_text", text: "" },
          });
        }
        outputText += delta.content;
        sse(res, "response.output_text.delta", {
          type: "response.output_text.delta", output_index: 0, content_index: textIndex,
          delta: delta.content,
        });
      }
    }
  }

  if (reasoningIndex !== -1 && textIndex === -1) {
    sse(res, "response.content_part.done", { type: "response.content_part.done", output_index: 0, content_index: 0 });
  }
  if (textIndex !== -1) {
    sse(res, "response.content_part.done", { type: "response.content_part.done", output_index: 0, content_index: textIndex });
  }

  const contentParts = [];
  if (reasoningIndex !== -1) contentParts.push({ type: "reasoning", summary: [], text: reasoningText });
  if (textIndex !== -1) contentParts.push({ type: "output_text", text: outputText });

  sse(res, "response.output_item.done", {
    type: "response.output_item.done", output_index: 0,
    item: { type: "message", role: "assistant", content: contentParts },
  });

  sse(res, "response.completed", {
    type: "response.completed",
    response: {
      id: respId, object: "response", model,
      output: [{ type: "message", role: "assistant", content: contentParts }],
      status: "completed",
    },
  });

  res.end();
}

async function handleNonStreamingResponse(res, data) {
  const model = data.model || config.model;
  const messages = convertInputToMessages(data.input);

  const resp = await fetch(`${config.target}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({ model, messages, max_tokens: data.max_output_tokens || 4096, stream: false }),
  });

  const chatResp = await resp.json();
  const choice = chatResp.choices?.[0];
  const content = [];

  if (choice?.message?.reasoning_content) {
    content.push({ type: "reasoning", summary: [], text: choice.message.reasoning_content });
  }
  if (choice?.message?.content) {
    content.push({ type: "output_text", text: choice.message.content });
  }

  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({
    id: chatResp.id, object: "response", model,
    output: [{ type: "message", role: "assistant", content }],
    status: "completed",
  }));
}

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200);
    res.end("ok");
    return;
  }

  if (req.method === "POST" && req.url === "/v1/responses") {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", async () => {
      try {
        const data = JSON.parse(body);
        if (data.stream) {
          await handleStreamingResponse(res, data);
        } else {
          await handleNonStreamingResponse(res, data);
        }
      } catch (err) {
        console.error("Proxy error:", err.message);
        if (!res.headersSent) {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: { message: err.message } }));
        } else {
          res.end();
        }
      }
    });
    return;
  }

  res.writeHead(404);
  res.end("Not Found");
});

server.listen(config.port, () => {
  console.log(`MiMo proxy running on http://localhost:${config.port}`);
  console.log(`Model: ${config.model}`);
  console.log(`Target: ${config.target}/v1/chat/completions`);
});
