# Windsurf Cascade Workflow

> Run DesignToMarketing MCP tools directly in Windsurf Cascade

## Quick Start

```bash
cd "/Users/denisdukhvalov/Documents/Windsurf projects/DesignToMarketingV2"
```

## Full Pipeline (Copy-paste for Cascade)

### Step 1: Create Project

```bash
npx tsx cascade-mcp.ts create_project '{
  "figmaUrl": "https://www.figma.com/design/wMaIY2fNOW0Pa2W02WZ0L2/MCP-Test?node-id=1-2&t=Xqqj7TiqHlDGGooi-11",
  "name": "Summer Sale Campaign"
}'
```

**Save the `projectId` from output!**

---

### Step 2: Import Figma Design

Uses Figma MCP at `http://127.0.0.1:3845/mcp` automatically:

```bash
npx tsx cascade-mcp.ts import_figma_design '{
  "projectId": "YOUR_PROJECT_ID_HERE"
}'
```

---

### Step 3: Review Design Context

```bash
npx tsx cascade-mcp.ts get_design_context '{
  "projectId": "YOUR_PROJECT_ID_HERE"
}'
```

---

### Step 4: Confirm Content Segments

```bash
npx tsx cascade-mcp.ts confirm_segments '{
  "projectId": "YOUR_PROJECT_ID_HERE",
  "segments": {
    "headline": "Summer Sale",
    "body": "Get 50% off all items",
    "cta": "Shop Now"
  }
}'
```

---

### Step 5: List Available Presets

```bash
# Social presets
npx tsx cascade-mcp.ts list_presets '{"category": "SOCIAL"}'

# Digital presets
npx tsx cascade-mcp.ts list_presets '{"category": "DIGITAL"}'

# Print presets
npx tsx cascade-mcp.ts list_presets '{"category": "PRINT"}'

# All presets
npx tsx cascade-mcp.ts list_presets '{}'
```

---

### Step 6: Create Batch with Presets

```bash
npx tsx cascade-mcp.ts create_batch '{
  "projectId": "YOUR_PROJECT_ID_HERE",
  "presetIds": ["PRESET_ID_1", "PRESET_ID_2", "PRESET_ID_3"],
  "name": "Social Media Package"
}'
```

**Save the `batchId` and `variantIds`!**

---

### Step 7: Generate SVGs for Each Variant

For each variant, generate an SVG:

```bash
npx tsx cascade-mcp.ts set_variant_svg '{
  "variantId": "VARIANT_ID_1",
  "svg": "<svg width=\"1080\" height=\"1080\">...</svg>"
}'
```

---

### Step 8: Preview All Variants

```bash
npx tsx cascade-mcp.ts preview_variants '{
  "batchId": "YOUR_BATCH_ID_HERE"
}'
```

Images saved to `public/assets/variants/`

---

### Step 9: Mark Final Versions

```bash
npx tsx cascade-mcp.ts mark_final '{
  "variantId": "VARIANT_ID_1",
  "versionId": "VERSION_ID_1"
}'
```

---

### Step 10: Complete & Generate All Formats

```bash
npx tsx cascade-mcp.ts complete_project '{
  "projectId": "YOUR_PROJECT_ID_HERE"
}'
```

Generates: PNG 1x/2x/3x, JPG, SVG, PDF

---

### Step 11: Get Download Summary

```bash
npx tsx cascade-mcp.ts get_download_summary '{
  "projectId": "YOUR_PROJECT_ID_HERE"
}'
```

---

## One-Liner Test

Test the whole pipeline with demo data:

```bash
npm run test-pipeline
```

---

## File Locations

- **Generated assets**: `public/assets/`
- **Variants**: `public/assets/variants/{variantId}/`
- **Final exports**: `public/assets/finals/{projectId}/{variantId}/`
- **Project data**: In-memory (lost on restart)

Access files at: `http://localhost:3001/assets/...`
