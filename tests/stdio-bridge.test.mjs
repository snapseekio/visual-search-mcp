import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  augmentToolsWithLocalImagePath,
  readLocalImageAsDataUri,
  transformToolCallArgs,
} from "../bin/visual-search-mcp.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN_PATH = path.resolve(__dirname, "..", "bin", "visual-search-mcp.mjs");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  [FAIL] ${name}`);
    console.error(`         ${err instanceof Error ? err.message : String(err)}`);
  }
}

console.log("=== 1. Unit Tests (Local Image Path & Schema Augmentation) ===");

await test("readLocalImageAsDataUri encodes a local PNG file to data URI", () => {
  const tmpFile = path.join(os.tmpdir(), `snapseek-test-${Date.now()}.png`);
  // Minimal valid 1x1 PNG bytes
  const pngBytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );
  fs.writeFileSync(tmpFile, pngBytes);
  try {
    const res = readLocalImageAsDataUri(tmpFile);
    assert.equal(res.mimeType, "image/png");
    assert.ok(res.dataUri.startsWith("data:image/png;base64,"));
  } finally {
    fs.unlinkSync(tmpFile);
  }
});

await test("transformToolCallArgs converts image_path to image_base64 for search_by_image & index_products", () => {
  const tmpFile = path.join(os.tmpdir(), `snapseek-test-${Date.now()}.jpg`);
  fs.writeFileSync(tmpFile, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]));
  try {
    const searchArgs = transformToolCallArgs("search_by_image", {
      image_path: tmpFile,
      max_price: 80,
    });
    assert.equal(searchArgs.image_path, undefined);
    assert.ok(searchArgs.image_base64.startsWith("data:image/jpeg;base64,"));
    assert.equal(searchArgs.max_price, 80);

    const indexArgs = transformToolCallArgs("index_products", {
      items: [{ product_id: "p1", image_path: tmpFile, title: "Test" }],
    });
    assert.equal(indexArgs.items[0].image_path, undefined);
    assert.ok(indexArgs.items[0].image_base64.startsWith("data:image/jpeg;base64,"));
  } finally {
    fs.unlinkSync(tmpFile);
  }
});

await test("augmentToolsWithLocalImagePath injects image_path into search_by_image and index_products", () => {
  const mocked = [
    {
      name: "search_by_image",
      description: "Search",
      inputSchema: { type: "object", properties: { image_url: { type: "string" } } },
    },
    {
      name: "index_products",
      description: "Index",
      inputSchema: {
        type: "object",
        properties: {
          items: {
            type: "array",
            items: { type: "object", properties: { product_id: { type: "string" } } },
          },
        },
      },
    },
  ];
  const out = augmentToolsWithLocalImagePath(mocked);
  assert.ok(out[0].inputSchema.properties.image_path);
  assert.ok(out[1].inputSchema.properties.items.items.properties.image_path);
});

console.log("\n=== 2. Live Stdio Child-Process Integration Tests ===");

await test("stdio bridge proxies initialize, notifications/initialized, tools/list, resources/list, prompts/list", async () => {
  const child = spawn(process.execPath, [BIN_PATH], {
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env },
  });

  const responses = [];
  let buf = "";
  child.stdout.on("data", (chunk) => {
    buf += chunk.toString("utf8");
    let idx;
    while ((idx = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (line) responses.push(JSON.parse(line));
    }
  });

  const send = (obj) => child.stdin.write(JSON.stringify(obj) + "\n");
  send({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
  send({ jsonrpc: "2.0", method: "notifications/initialized" });
  send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  send({ jsonrpc: "2.0", id: 3, method: "resources/list" });
  send({ jsonrpc: "2.0", id: 4, method: "prompts/list" });

  const deadline = Date.now() + 15000;
  while (responses.length < 4 && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 100));
  }
  child.kill();

  assert.equal(responses.length, 4, `Expected 4 responses, got ${responses.length}`);
  const byId = new Map(responses.map((r) => [r.id, r]));
  assert.equal(byId.get(1).result.serverInfo.name, "snapseek-mcp");
  assert.ok(byId.get(2).result.tools.length >= 9, `Expected >=9 tools, got ${byId.get(2).result.tools.length}`);
  const searchTool = byId.get(2).result.tools.find((t) => t.name === "search_by_image");
  assert.ok(searchTool.inputSchema.properties.image_path, "Missing injected image_path");
  assert.ok(searchTool.inputSchema.properties.image_base64, "Missing image_base64");
  assert.deepEqual(byId.get(3).result.resources, []);
  assert.deepEqual(byId.get(4).result.prompts, []);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
