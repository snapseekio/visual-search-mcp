#!/usr/bin/env node
/**
 * SnapSeek Visual Search MCP Server (Stdio Bridge -> Remote Streamable HTTP)
 *
 * Bridges any local MCP client (Claude Desktop, Cursor, Claude Code, Windsurf,
 * VS Code Copilot, etc.) to https://www.snapseek.io/api/mcp and adds native
 * local filesystem `image_path` support (automatically base64-encoded before
 * sending to SnapSeek's AI visual search engine).
 *
 * Environment variables:
 *   SNAPSEEK_API_KEY   - Your SnapSeek API key (sk_live_...), free 500 SKUs at https://www.snapseek.io/dashboard/settings
 *   SNAPSEEK_MCP_URL   - Optional endpoint override (default: https://www.snapseek.io/api/mcp)
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const DEFAULT_ENDPOINT = "https://www.snapseek.io/api/mcp";
const MAX_LOCAL_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB

function parseCliArgs(argv) {
  const opts = {
    endpoint: process.env.SNAPSEEK_MCP_URL || DEFAULT_ENDPOINT,
    apiKey: process.env.SNAPSEEK_API_KEY || "",
    showHelp: false,
    showVersion: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") opts.showHelp = true;
    else if (arg === "--version" || arg === "-v") opts.showVersion = true;
    else if (arg === "--endpoint" && argv[i + 1]) opts.endpoint = argv[++i];
    else if (arg === "--api-key" && argv[i + 1]) opts.apiKey = argv[++i];
  }
  return opts;
}

const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export function readLocalImageAsDataUri(imagePath) {
  const resolved = path.resolve(String(imagePath));
  if (!fs.existsSync(resolved)) {
    throw new Error(`Local image_path does not exist: ${resolved}`);
  }
  const stat = fs.statSync(resolved);
  if (!stat.isFile()) {
    throw new Error(`image_path is not a file: ${resolved}`);
  }
  if (stat.size > MAX_LOCAL_IMAGE_BYTES) {
    throw new Error(
      `Local image exceeds 10MB limit (${(stat.size / (1024 * 1024)).toFixed(2)}MB): ${resolved}`,
    );
  }
  const ext = path.extname(resolved).toLowerCase();
  const mime = MIME_BY_EXT[ext] || "image/jpeg";
  const b64 = fs.readFileSync(resolved).toString("base64");
  return {
    dataUri: `data:${mime};base64,${b64}`,
    mimeType: mime,
  };
}

export function augmentToolsWithLocalImagePath(tools) {
  if (!Array.isArray(tools)) return tools;
  return tools.map((tool) => {
    if (tool?.name === "search_by_image" && tool.inputSchema?.properties) {
      return {
        ...tool,
        description: `${tool.description} Also supports local filesystem 'image_path' via the stdio bridge.`,
        inputSchema: {
          ...tool.inputSchema,
          properties: {
            ...tool.inputSchema.properties,
            image_path: {
              type: "string",
              description:
                "Local filesystem path to a JPG/PNG/WebP photo (automatically read and base64-encoded by the local stdio bridge).",
            },
          },
        },
      };
    }
    if (
      tool?.name === "index_products" &&
      tool.inputSchema?.properties?.items?.items?.properties
    ) {
      const itemSchema = tool.inputSchema.properties.items.items;
      return {
        ...tool,
        description: `${tool.description} Also supports local filesystem 'image_path' per item via the stdio bridge.`,
        inputSchema: {
          ...tool.inputSchema,
          properties: {
            ...tool.inputSchema.properties,
            items: {
              ...tool.inputSchema.properties.items,
              items: {
                ...itemSchema,
                properties: {
                  ...itemSchema.properties,
                  image_path: {
                    type: "string",
                    description:
                      "Local filesystem path to a JPG/PNG/WebP product photo (automatically read and hosted on SnapSeek CDN).",
                  },
                },
              },
            },
          },
        },
      };
    }
    return tool;
  });
}

export function transformToolCallArgs(toolName, rawArgs) {
  if (!rawArgs || typeof rawArgs !== "object") return rawArgs;
  const args = { ...rawArgs };

  if (toolName === "search_by_image" && args.image_path && !args.image_url && !args.image_base64) {
    const { dataUri, mimeType } = readLocalImageAsDataUri(args.image_path);
    args.image_base64 = dataUri;
    args.mime_type = args.mime_type || mimeType;
    delete args.image_path;
  }

  if (toolName === "index_products" && Array.isArray(args.items)) {
    args.items = args.items.map((item) => {
      if (item && typeof item === "object" && item.image_path && !item.image_url && !item.image_base64) {
        const next = { ...item };
        const { dataUri, mimeType } = readLocalImageAsDataUri(next.image_path);
        next.image_base64 = dataUri;
        next.mime_type = next.mime_type || mimeType;
        delete next.image_path;
        return next;
      }
      return item;
    });
  }

  return args;
}

export async function forwardJsonRpc(requestObj, { endpoint, apiKey }) {
  const payload = { ...requestObj };
  if (payload.method === "tools/call" && payload.params?.name) {
    try {
      payload.params = {
        ...payload.params,
        arguments: transformToolCallArgs(payload.params.name, payload.params.arguments),
      };
    } catch (localErr) {
      return {
        jsonrpc: "2.0",
        id: payload.id ?? null,
        result: {
          isError: true,
          content: [
            {
              type: "text",
              text: localErr instanceof Error ? localErr.message : String(localErr),
            },
          ],
        },
      };
    }
  }

  const headers = {
    "Content-Type": "application/json",
    "User-Agent": "snapseek-visual-search-mcp/1.1.0",
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  // Notifications return 202 with no response body
  if (res.status === 202 || res.status === 204) {
    return null;
  }

  const text = await res.text();
  if (!text.trim()) {
    return null;
  }

  let json;
  try {
    json = JSON.parse(text);
  } catch {
    return {
      jsonrpc: "2.0",
      id: payload.id ?? null,
      error: {
        code: -32000,
        message: `SnapSeek MCP endpoint returned HTTP ${res.status}: ${text.slice(0, 200)}`,
      },
    };
  }

  if (payload.method === "tools/list" && json?.result?.tools) {
    json.result.tools = augmentToolsWithLocalImagePath(json.result.tools);
  }

  return json;
}

async function runStdioServer() {
  const opts = parseCliArgs(process.argv.slice(2));

  if (opts.showHelp) {
    console.error(`SnapSeek Visual Search MCP Server v1.1.0

Usage:
  npx -y @snapseek/visual-search-mcp [options]

Options:
  --api-key <key>      SnapSeek API key (or set SNAPSEEK_API_KEY env var)
  --endpoint <url>     Remote MCP endpoint (default: ${DEFAULT_ENDPOINT})
  -v, --version        Show version
  -h, --help           Show help

Get a free API key (500 SKUs free forever):
  https://www.snapseek.io/dashboard/settings
Docs:
  https://www.snapseek.io/mcp`);
    process.exit(0);
  }

  if (opts.showVersion) {
    console.error("1.1.0");
    process.exit(0);
  }

  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error: invalid JSON" },
        }) + "\n",
      );
      return;
    }

    const isNotification = msg.id === undefined && typeof msg.method === "string" && msg.method.startsWith("notifications/");

    try {
      const response = await forwardJsonRpc(msg, opts);
      if (response && !isNotification) {
        process.stdout.write(JSON.stringify(response) + "\n");
      }
    } catch (err) {
      if (!isNotification) {
        process.stdout.write(
          JSON.stringify({
            jsonrpc: "2.0",
            id: msg.id ?? null,
            error: {
              code: -32603,
              message: err instanceof Error ? err.message : "Failed to reach SnapSeek MCP endpoint",
            },
          }) + "\n",
        );
      }
    }
  });

  process.on("SIGINT", () => process.exit(0));
  process.on("SIGTERM", () => process.exit(0));
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  runStdioServer();
}
