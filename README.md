<div align="center">
  <img src="https://www.snapseek.io/images/snapseek-app-logo.png" alt="SnapSeek Logo" width="96" height="96" />
  <h1>SnapSeek Visual Search MCP Server</h1>
  <p><strong>AI photo search, catalog indexing, and &lt;50ms Find Similar product recommendations for e-commerce — over Remote Streamable HTTP or Local Stdio.</strong></p>
  <p>
    <a href="https://www.snapseek.io/mcp"><img src="https://img.shields.io/badge/Docs-snapseek.io%2Fmcp-7c3aed" alt="Docs" /></a>
    <a href="https://glama.ai/mcp/servers/snapseekio/visual-search-mcp"><img src="https://glama.ai/mcp/servers/snapseekio/visual-search-mcp/badges/score.svg" alt="SnapSeek Visual Search MCP server on Glama" /></a>
    <a href="https://mcpservers.org/servers/snapseekio/visual-search-mcp"><img src="https://mcpservers.org/badge.svg" alt="Listed on mcpservers.org" /></a>
    <a href="https://www.snapseek.io/api/mcp"><img src="https://img.shields.io/badge/MCP-Streamable%20HTTP%20%2B%20Stdio-10b981" alt="MCP Transport" /></a>
    <a href="https://apps.shopify.com/snapseek"><img src="https://img.shields.io/badge/Shopify-App%20Store-95bf47" alt="Shopify App Store" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue" alt="MIT License" /></a>
    <a href="https://www.tensorblock.co/mcp/servers/github-snapseekio-visual-search-mcp-3d13eb87"><img src="https://mcp-index.tensorblock.co/v1/servers/github-snapseekio-visual-search-mcp-3d13eb87/badge.svg" alt="Indexed on TensorBlock MCP Index" /></a>
  </p>
</div>

Give **Claude Code, Cursor, Claude Desktop, Windsurf, or any custom AI shopping agent** real visual product search across your catalog — powered by **Dual AI Engines**:

- **Universal Multi-Category AI (1024d)** — jewelry, furniture, lighting, home decor, fabrics/textiles, beauty, auto & spare parts, and mixed catalogs.
- **Fashion Specialist AI** — multi-item outfit detection & fine-grained apparel, footwear, and handbag matching.
- **500 SKUs Free Forever** — no credit card required. Works for **any e-commerce store** (WooCommerce, Magento, headless, custom databases, or Shopify).

---

## Quick Start (2 Ways to Connect)

First, get your free API key (`sk_live_...`) at **[snapseek.io/dashboard/settings](https://www.snapseek.io/dashboard/settings)** (includes **500 indexed products free forever**).

### Option 1: Remote Streamable HTTP (Zero Install — Recommended)

Endpoint: `https://www.snapseek.io/api/mcp`

**Claude Code (1 command):**
```bash
claude mcp add --transport http snapseek https://www.snapseek.io/api/mcp \
  --header "Authorization: Bearer sk_live_YOUR_API_KEY"
```

**Cursor / Windsurf / Generic HTTP MCP (`mcp.json`):**
```json
{
  "mcpServers": {
    "snapseek": {
      "url": "https://www.snapseek.io/api/mcp",
      "headers": {
        "Authorization": "Bearer sk_live_YOUR_API_KEY"
      }
    }
  }
}
```

### Option 2: Local Stdio Bridge (Supports Local `image_path` Files)

Use the lightweight zero-dependency stdio bridge in this repository if your client prefers stdio (e.g., **Claude Desktop**) or you want agents to pass **local filesystem image paths** (`image_path: "/path/to/photo.jpg"`):

```json
{
  "mcpServers": {
    "snapseek": {
      "command": "node",
      "args": ["/path/to/visual-search-mcp/bin/visual-search-mcp.mjs"],
      "env": {
        "SNAPSEEK_API_KEY": "sk_live_YOUR_API_KEY"
      }
    }
  }
}
```

Or run directly via GitHub with `npx`:
```bash
SNAPSEEK_API_KEY=sk_live_YOUR_API_KEY npx -y github:snapseekio/visual-search-mcp
```

---

## Built-In Tools (9)

| Tool | Description | Key Inputs |
|---|---|---|
| `get_account_status` | Inspect active plan, indexed SKU quota, monthly queries, QPS, and active AI engine | — |
| `set_retrieval_profile` | Switch your catalog engine between `universal` (1024d all-category) and `fashion` (outfit detection) | `retrieval_profile` |
| `index_products` | Index 1–20 products using URLs, base64, or local `image_path` with automatic Fashion vs Universal engine classification (`retrieval_profile="auto"`) | `items[]`, `retrieval_profile` |
| `import_catalog_csv_url` | Bulk import a catalog from any public HTTPS CSV URL (Shopify CSV or generic CSV) with auto engine classification and sync/async execution | `csv_url`, `retrieval_profile`, `max_rows` |
| `get_import_job_status` | Poll live progress & completion stats for an async CSV import job | `task_id` |
| `list_indexed_products` | List indexed SKUs in your private SnapSeek catalog with pagination | `limit`, `offset` |
| `delete_products` | Remove products from both the Elasticsearch vector index and metadata store | `product_ids[]` |
| `search_by_image` | AI visual search by `image_url`, `image_base64`, or local `image_path` with price/currency/title filtering (`use_demo=true` searches public fashion demo) | `image_url` / `image_base64` / `image_path`, `top_k`, `min_price`, `max_price`, `currency`, `title_contains`, `use_demo` |
| `find_similar_products` | Zero-GPU (`<50ms`) Elasticsearch vector similarity lookup for PDP "Visually Similar" & "Sold-Out Alternatives" | `product_id`, `top_k`, `min_price`, `max_price`, `currency`, `title_contains` |

---

## Example Prompts in Claude / Cursor

- *"Index these 5 necklace photos from `./catalog/` with their titles and USD prices into my SnapSeek universal index."*
- *"Search my catalog for items visually similar to `/Users/me/Desktop/customer-photo.jpg` under $80 USD."*
- *"SKU `RING-402` just sold out — call `find_similar_products` and recommend the top 4 in-stock visual alternatives."*
- *"Test SnapSeek's fashion specialist engine against the public demo catalog using this street-style photo URL."*

---

## Plans & Quotas

| Plan | Monthly (USD) | Annual (USD) | Prepaid Pass (CNY · Alipay / WeChat) | Indexed SKUs | Concurrency |
|---|---|---|---|---:|---:|
| **Free** | $0 forever | $0 forever | ¥0 永久免费 | 500 | 1 QPS |
| **Starter** | $9.90/mo | $94.80/yr | ¥69 / 30天 · ¥668 / 365天 | 3,000 | 3 QPS |
| **Growth** | $39.90/mo | $358.80/yr | ¥288 / 30天 · ¥2,588 / 365天 | 10,000 | 10 QPS |
| **Pro** | $99.90/mo | $958.80/yr | ¥718 / 30天 · ¥6,888 / 365天 | 30,000 | 20 QPS |
| **Elite** | $299.90/mo | $2,998.80/yr | ¥2,158 / 30天 · ¥21,588 / 365天 | 100,000 | 50 QPS |

Manage subscriptions, prepaid passes (Alipay, WeChat Pay, Cards, Apple/Google Pay), and API keys at **[snapseek.io/dashboard/settings](https://www.snapseek.io/dashboard/settings)**.

---

## Inspect Online (Glama)

You can browse all 7 tools, check the server quality score, and test SnapSeek Visual Search MCP online with MCP Inspector via the **[Glama MCP Server Listing](https://glama.ai/mcp/servers/snapseekio/visual-search-mcp)**:

[![SnapSeek Visual Search MCP server](https://glama.ai/mcp/servers/snapseekio/visual-search-mcp/badge.svg)](https://glama.ai/mcp/servers/snapseekio/visual-search-mcp)

---

## Development & Testing

Requires Node.js >= 18 (zero external runtime dependencies):

```bash
git clone https://github.com/snapseekio/visual-search-mcp.git
cd visual-search-mcp
npm test
```

## Links

- **MCP Documentation**: [https://www.snapseek.io/mcp](https://www.snapseek.io/mcp)
- **Live Remote Endpoint**: [https://www.snapseek.io/api/mcp](https://www.snapseek.io/api/mcp)
- **Shopify App Store**: [https://apps.shopify.com/snapseek](https://apps.shopify.com/snapseek)
- **Support**: `support@snapseek.io`
