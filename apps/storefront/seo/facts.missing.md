# Missing Facts Checklist (`seo/facts.missing.md`)

Questions that require any of the unverified facts below are marked `status: "needs-fact"` in `seo/questions.json` and are **not published** until verified details are supplied by the store owner and added to `seo/facts.json`.

## Sitewide & Operations

- [ ] **Order tracking portal URL & tracking email timeline**: Exact URL or steps customers use to track Royal Mail, DPD, and DHL parcels after dispatch, and how many hours after dispatch tracking numbers are emailed.
- [ ] **Customer support working hours**: Exact UK opening days/hours (e.g. Mon–Fri 9:00–17:00 GMT/BST) for email and WhatsApp responses.
- [ ] **Refund processing timeframe**: Exact number of business days for Bank Transfer vs Cryptocurrency refunds after a returned parcel is received.
- [ ] **Discrete packaging details**: Exact packaging specification (plain unbranded box/envelope, sender label format) if you want to answer packaging/privacy questions.
- [ ] **Local pickup / physical retail store**: Confirm explicitly whether in-person collection is unavailable (online-only fulfillment from London office address).
- [ ] **Out-of-stock restock schedule**: Typical restock cadence or back-in-stock notification availability.
- [ ] **Free shipping threshold (if any)**: Confirm whether any order value qualifies for free UK or EU shipping, or if flat courier rates always apply.
- [ ] **Wholesale distributor / reseller application terms**: Formal reseller requirements, territory rules, and payment terms for recurring B2B accounts beyond the 500+ unit inquiry form.
- [ ] **Invoice / VAT receipt download**: Where customers obtain a downloadable VAT invoice or order receipt (emailed automatically vs requested via support).

## Product-Level Gaps

- [ ] **Missing structured `specs` on ~72 products**: Only ~24 of 96 products currently have structured `specs` tables in `src/lib/pharmaqo_catalog.json` (e.g. `Active Ingredient`, `Form`, `Packaging`, `Storage`). Adding verified `specs` (concentration, pack size/vial volume/tablet count, storage temperature, shelf life) to the remaining products will unlock richer product-specific Q&A automatically on the next `questions:build`.
- [ ] **Verified product-specific storage & shelf-life guidance**: Only 11 products currently list verified storage notes in `specs`. Confirm standard storage guidance per category (injectables, orals, peptides/HGH, SARMs) before enabling storage questions sitewide.
- [ ] **Batch code authenticity guide**: Confirm exact steps/URL if Pharmaqo Labs uses a scratch-off verification code in addition to the 6-character batch lookup on `/batch-results`.
