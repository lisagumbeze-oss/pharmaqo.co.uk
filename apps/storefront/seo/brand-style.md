# Pharmaqo Blog Visual & AI Image Style Guide (`brand-style.md`)

## Brand Palette & Aesthetic

- **Primary Dark:** `#0E1116` (deep architectural charcoal/ink)
- **Light Surface / Paper:** `#F6F5F1` (warm laboratory off-white)
- **Brand Accent:** `#5D0261` / `#690278` (deep laboratory violet) with subtle `#D98CE6` highlight on dark surfaces
- **Support Accent:** `#0B6B5B` / `#19C3A6` (analytical verification teal for QA/testing visuals)
- **Lighting & Mood:** Clean, clinical UK analytical laboratory photography, crisp studio lighting, minimalist architectural depth, high contrast, editorial precision.

## Subject Rules

- **Product-specific posts:** Always use the **real product photo from `src/lib/pharmaqo_catalog.json`** for product depictions; use AI-generated visuals only for conceptual headers, laboratory verification scenes, logistics/packaging concepts, and abstract editorial backgrounds.
- **Allowed scenes:** Modern analytical chemistry lab glassware, HPLC chromatograph screens (without readable garbled text), clean warehouse logistics, minimalist geometric dark-and-violet editorial headers.
- **Strictly prohibited:**
  - No real people's likenesses, celebrities, or minors
  - No logos, trademarks, or packaging of third-party brands
  - No embedded text or lettering inside AI-generated images
  - No syringes in use, medical procedures, or imagery implying unverified health outcomes

## Technical Budgets

- **Featured image:** `1200×630` (16:9 / OG-ready), WebP/AVIF or clean SVG fallback, target < 250 KB, `fetchPriority="high"`.
- **In-post images:** `960×540`, lazy-loaded (`loading="lazy"`), target < 150 KB, descriptive contextual `alt` text.
- **Provenance:** Record generator, prompt, date, and `aiGenerated` flag in `seo/image-manifest.json`.
