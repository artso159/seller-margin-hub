# Seller Margin Hub

Free, fee-accurate profit calculators for online sellers — no sign-up, no build step, no
backend. Eight static pages: a hub with three calculators and one dedicated page per platform or
question.

| Page | What it answers |
| --- | --- |
| **`index.html`** (hub) | Etsy fees, KDP royalties and POD margin/ROAS in one place, with the fee-sources table and the seller FAQ. |
| **`etsy-fee-calculator.html`** | What Etsy takes (listing, 6.5% transaction, 3% + $0.25 processing, Offsite Ads) and what you keep after COGS and postage, plus the break-even price. |
| **`ebay-fee-calculator.html`** | The 13.6% / 15.3% / 13.25% / 8% final value fee by category, the $0.30–$0.40 per-order fee, insertion and Promoted Listings, with break-even price and max ad rate. |
| **`amazon-fba-calculator.html`** | Referral fee, the 2026 US fulfillment card by size/weight/price band, the 3.5% fuel surcharge, peak rates, storage and profit per unit. |
| **`roas-break-even-calculator.html`** | Margin before ads, break-even ROAS, target-profit ROAS, max CPA and monthly profit at any ROAS. |
| **`kdp-royalty-calculator.html`** | Printing cost by trim/page count/ink, the 50% or 60% royalty band, profit after ACOS or CPC ads, and the full US printing-cost table. |
| **`shopify-fee-calculator.html`** | Card rates by plan, the 30¢ per-order fee, third-party gateway costs, subscription per order and a plan comparison. |
| **`tiktok-shop-fee-calculator.html`** | The 6% / 5% referral fee, affiliate commission, fulfilment cost and the maximum commission your margin can carry. |

Everything runs in the browser. Results update as you type, and each calculator has a copy button
that puts a plain-text summary of the numbers on the clipboard.

---

## Files

```
seller-margin-hub/
├── index.html                   # hub: three calculators, sources, FAQ, links to the tool pages
├── etsy-fee-calculator.html     # dedicated Etsy page
├── ebay-fee-calculator.html     # dedicated eBay page
├── amazon-fba-calculator.html   # dedicated Amazon FBA page + fulfillment table
├── roas-break-even-calculator.html
├── kdp-royalty-calculator.html  # dedicated KDP page + printing-cost table
├── shopify-fee-calculator.html  # dedicated Shopify page + plan comparison
├── tiktok-shop-fee-calculator.html
├── styles.css                   # design system, layout, responsive rules
├── calc.js                      # calculation engine only (no DOM, UMD — works in Node too)
├── app.js                       # UI wiring: tabs, live rendering, copy, presets, plan compare
├── sitemap.xml                  # all eight URLs
├── assets/
│   ├── favicon.svg
│   ├── icon-512.png             # apple-touch-icon
│   └── og-cover.png             # 1200×630 social preview
├── robots.txt
├── README.md
├── tools/
│   └── build_pages.py           # regenerates the seven tool pages
└── tests/
    ├── test_calc.py             # 428 checks: fee math, UI, layout, page metadata, affiliate rel
    ├── make_og_image.py         # regenerates og-cover.png / icon-512.png
    └── screenshots/             # generated desktop + mobile captures
```

Deploy **only** the HTML files, `styles.css`, `calc.js`, `app.js`, `sitemap.xml`, `assets/`,
`robots.txt` (and `README.md` if you want it public). `tests/` and `tools/` are development
tooling — `tools/build_pages.py` writes HTML that is already committed, so nothing needs to run
in production.

---

## Deploy

### GitHub Pages

1. Create a repository (public, or private with Pages enabled on a paid plan).
2. Upload every `.html` page, `styles.css`, `calc.js`, `app.js`, `sitemap.xml`, `assets/`,
   `robots.txt` to the repository root (`main` branch). Keep the folder structure — `assets/`
   must sit next to `index.html`.
3. **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch `main`,
   folder `/ (root)`. Save.
4. The site appears at `https://<user>.github.io/<repo>/` within a minute or two.

No build command, no dependencies, no framework. Relative paths work in a subdirectory, so a
project page (`/seller-margin-hub/`) is fine.

### Cloudflare Pages

1. **Workers & Pages → Create → Pages → Upload assets** (or connect the repo).
2. Build command: **none**. Output directory: **`/`** (root).
3. Upload the same files. You get `https://<project>.pages.dev/`.

### After the first deploy — 3 things to change

1. **Absolute URLs for social cards.** After the domain is known, replace the relative
   `assets/og-cover.png` in the `og:image` / `twitter:image` tags with the full URL, e.g.
   `https://your-domain.com/assets/og-cover.png`, and add
   `<meta property="og:url" content="https://your-domain.com/">`.
2. **Canonical tag.** Add
   `<link rel="canonical" href="https://your-domain.com/" />` in `<head>`.
3. **`robots.txt`.** Add `Sitemap: https://your-domain.com/sitemap.xml` once you create a
   sitemap, and submit the property in Google Search Console.

Optional: add `CNAME` with your custom domain for GitHub Pages, and a `sitemap.xml`.

---

## Making money with it

### AdSense slots

Two placeholders are already in `index.html`:

```html
<div class="ad-slot" data-ad-slot="leaderboard-top" aria-hidden="true"><span>Advertisement</span></div>
...
<div class="ad-slot" data-ad-slot="footer" aria-hidden="true"><span>Advertisement</span></div>
```

To go live:

1. Paste the AdSense loader once, before `</head>`:
   ```html
   <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-XXXXXXXXXXXXXXXX" crossorigin="anonymous"></script>
   ```
2. Replace each `.ad-slot` block with your ad unit:
   ```html
   <ins class="adsbygoogle" style="display:block"
        data-ad-client="ca-pub-XXXXXXXXXXXXXXXX"
        data-ad-slot="1234567890"
        data-ad-format="auto" data-full-width-responsive="true"></ins>
   <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
   ```
3. Drop `aria-hidden="true"` from the container once real ads render.
4. AdSense needs an approved site with original content and a privacy policy that mentions
   cookies — add a privacy page before applying. Never click your own ads.

### Affiliate / referral links

The resources section is built for them. Each card already carries `rel="sponsored noopener"`
and a `data-aff` hook:

```html
<a class="res-card" href="#" data-aff="creative-fabrica" rel="sponsored noopener" target="_blank">
```

Replace `href="#"` with your tracked URL. The affiliate disclosure line sits directly under
the cards in both `index.html` and this README's design notes — keep it.

**Current state (2026-12-10):** only Creative Fabrica is live, with the tracked link
`https://www.creativefabrica.com/ref/30789207/`. The five cards that still had `href="#"`
(Canva Pro, Printify, Printful, Book Bolt, Gumroad) are kept in `index.html` inside an HTML
comment marked `HIDDEN 2026-12-10` in `#resources`, so they render nowhere. To bring one back,
put its tracked URL in place of `#` and remove the comment markers around it.

Good programmes for this audience: Creative Fabrica, Canva, Printify, Printful, Book Bolt,
Gumroad, Placeit, EverBee/eRank for Etsy research.

---

## How the numbers are calculated

All rates were read from the platforms' own help pages on **2026-12-10** and are linked in the
site's “Every rate, with its source” table.

### Etsy (US shop, USD, Etsy Payments)

| Fee | Rate |
| --- | --- |
| Listing | $0.20 per listing, also on auto-renew after a sale |
| Transaction | 6.5% × (item + shipping + gift wrap) |
| Payment processing | 3% × order total + $0.25 |
| Offsite Ads | 15% under $10k revenue, 12% at $10k+, capped at $100 per order |

- Order total = item price + shipping charged + gift wrap.
- Net profit = order total − all fees − COGS − actual shipping cost.
- Margin = net profit ÷ **item price** (not order total); the KPI “fees as % of order” uses the
  order total as its denominator.
- Break-even price solves net profit = 0 for the item price, holding shipping, gift wrap, COGS
  and the Offsite Ads setting fixed. It is solved numerically (bisection) so the $100 Offsite
  Ads cap is handled correctly, then rounded **up** to the cent.
- Sales tax is excluded on both sides. In reality Etsy charges processing on the tax-inclusive
  total, so a live order can cost a few cents more; the UI says so.

### Amazon KDP paperback (Amazon.com, USD)

Royalty = (rate × list price) − printing cost, each rounded to the cent, where the rate is
**60% at a list price of $9.99 or more** and **50% at $9.98 or less**.

Printing cost = fixed cost + (page count × per-page cost), per the US table:

| Ink / paper | Pages | Regular trim | Large trim |
| --- | --- | --- | --- |
| Black ink, cream/white | 24–110 | $2.30 flat | $2.84 flat |
| Black ink, cream/white | 111–828 | $1.00 + $0.012 pp | $1.00 + $0.017 pp |
| Black ink, groundwood | 24–112 | $2.23 flat | $2.75 flat |
| Black ink, groundwood | 113–828 | $1.00 + $0.0114 pp | $1.00 + $0.0162 pp |
| Premium color | 24–40 | $3.60 flat | $4.20 flat |
| Premium color | 41–828 | $1.00 + $0.065 pp | $1.00 + $0.08 pp |
| Standard color | 72–600 | $1.00 + $0.0255 pp | $1.00 + $0.0402 pp |

- “Large trim” = wider than 6.12 in (155.5 mm) or taller than 9 in (228.6 mm), so 8.5×8.5 and
  8.5×11 are large trim.
- Minimum list price = printing cost ÷ royalty rate, kept consistent with the 50%/60% bands and
  rounded up to the cent. Maximum is $250.00.
- Advertising: ACOS mode charges `acos% × list price` per sale; CPC mode charges
  `cost per click ÷ click-to-sale rate`. Break-even ACOS = royalty ÷ list price.
- Page-count boundaries: KDP's chart lists the flat band as “24–110 pages” and the per-page band
  as “110–828 pages”. At exactly 110 pages this tool charges the flat fee (the cheaper, and the
  band the chart labels first); if KDP bills 110 pages per-page, the difference is $0.02 on
  black ink.

### eBay (US seller, no Store subscription, USD)

| Fee | Rate |
| --- | --- |
| Final value fee — most categories | 13.6% of the sale up to $7,500 per item, 2.35% above |
| Final value fee — books/movies/music | 15.3% up to $7,500, 2.35% above |
| Final value fee — trading cards | 13.25% up to $7,500, 2.35% above |
| Final value fee — sneakers | 8% at $150+, no per-order fee; 13.6% plus per-order below |
| Final value fee — jewelry & watches | 15% up to $5,000; 9% of the whole sale above |
| Per-order fee | $0.30 for sales of $10.00 or less, $0.40 above |
| Insertion | 250 free listings a month, then $0.35 |
| Promoted Listings (general) | seller-set ad rate on the sale, charged when the item sells |

- Sale total = item price + buyer-paid shipping (sales tax excluded from the model; eBay charges
  the fee on it too, which the fineprint notes).
- Net profit = sale total − final value fee − per-order fee − insertion − ad fee − COGS − postage.
- Break-even price is solved numerically so the $7,500 tier and the sneaker threshold are handled.
- Max ad rate = (sale − fees − COGS − postage) ÷ sale.

### Amazon FBA (US, standard size, 2026 card)

- Referral fee = category rate × sale price, minimum $0.30 (15% most categories, 8% electronics,
  12% automotive/industrial, 5%/10%/17% clothing by price band, 45% device accessories; media adds
  a $1.80 closing fee).
- Fulfillment fee = the 2026 standard-size cell for size tier, shipping-weight band and price band
  (under $10 / $10–$50 / over $50); above 48 oz large standard adds $0.08 per started 4 oz.
- Fuel and logistics surcharge: 3.5% on the fulfillment fee since 17 April 2026 (toggle).
- Holiday peak card replaces the non-peak card from 15 Oct 2026 to 14 Jan 2027 (toggle).
- Storage and inbound placement are per-unit inputs; the selling plan is $39.99/month spread over
  the units per month, or $0.99 per item on Individual.
- Break-even price is solved numerically; max product cost = price − all fees.

### Break-even ROAS

- Kept revenue = (price + shipping) × (1 − return rate).
- Contribution = kept revenue − platform fees − COGS − shipping − return postage × return rate.
- Margin before ads = contribution ÷ kept revenue.
- Break-even ROAS = kept revenue ÷ contribution = 1 ÷ margin.
- Target-profit ROAS = 1 ÷ (margin − target margin).
- Max CPA = contribution. Profit at a given ROAS = contribution − kept revenue ÷ ROAS.

### POD

- Revenue = retail price + shipping charged.
- Contribution = revenue − product cost − shipping cost − (platform % × revenue + fixed fee).
- Net profit = contribution − ad spend; margin = net ÷ revenue.
- Break-even ROAS = revenue ÷ contribution (the highest ad spend that still breaks even is the
  contribution itself, i.e. max CPA).

### Shopify (US store, USD)

| Plan | Monthly | Yearly | Standard card | Premium card | Third-party fee |
| --- | --- | --- | --- | --- | --- |
| Basic | $39 | $29 | 2.9% + 30¢ | 3.5% + 30¢ | 2% |
| Grow | $105 | $89 | 2.7% + 30¢ | 3.3% + 30¢ | 1% |
| Advanced | $399 | $359 | 2.5% + 30¢ | 3.1% + 30¢ | 0.6% |

- Source: `shopify.com/pricing`, read 2026-12-10. International cards add 1% to the Shopify
  Payments rate.
- Shopify Payments: processing = card rate × (item + shipping) + 30¢.
- Third-party gateway: Shopify charges its third-party fee on the order, and the gateway's own
  rate + fixed fee is added on top (both editable, default 2.9% + $0.30).
- Subscription per order = plan price ÷ orders per month (monthly or yearly billing); monthly
  profit = net per order × orders − subscription.
- The comparison table applies every plan's card rate and subscription to the same order.

### TikTok Shop (US, USD)

- Referral fee = rate × (customer payment + platform discount − tax), and the base includes
  shipping the buyer pays. Rate is 6% for most categories, 5% for fine-jewelry sub-categories
  and all Pre-Owned (Seller University page updated 2026-12-01).
- Affiliate commission = seller-set rate (1%–80%) × item revenue, excluding shipping and tax.
  No commission is charged when no creator drove the sale, so the field takes 0.
- TikTok states the referral fee covers all TikTok Shop fees except shipping and tax, so no
  separate payment processing fee is modelled.
- Net = fee base − referral fee − creator commission − COGS − fulfilment − ad spend.
- Max affiliate commission = (fee base − referral fee − COGS − fulfilment − ads) ÷ item price:
  the commission rate at which the order reaches exactly $0.
- Break-even price solves net = 0 for the item price with shipping charged, COGS, fulfilment and
  ads held fixed, rounded up to the cent.
- The temporary 2.9% high-value tier (through 2026-12-31) is not applied automatically; a
  custom referral rate can be entered instead.

### What is intentionally out of scope

- Kindle eBook royalties, KDP hardcover, Expanded Distribution (40%).
- Non-US Etsy shops and non-USD currencies (fees by country differ — the help page is linked).
- VAT/GST/sales tax, Etsy Ads, KDP currency conversion, returns/refunds, storage or studio
  overheads.
- Shopify apps, themes, POS and Shopify Tax (0.35%); TikTok Shop UK/EU rates, FBT charges,
  refund administration fees and free samples.

---

## Tests

`tests/test_calc.py` runs the shipped `calc.js` inside a real Chromium engine and checks it
against hand-computed values from the tables above, then drives the UI (tabs, live updates,
free-shipping toggle, presets, ACOS/CPC switch, Shopify plan switching, TikTok custom rate,
eBay category switching, FBA surcharge/peak toggles and the ROAS target, copy button). It also
sweeps all eight pages for title/description/canonical/og:url, JSON-LD (WebApplication,
BreadcrumbList, FAQPage), H1 count, internal links, affiliate `rel`, the sitemap's eight URLs,
console errors and mobile horizontal scroll, and cross-checks the generated KDP printing-cost
table and eBay example values against `calc.js`.

```bash
pip install playwright
python -m playwright install chromium
python3 seller-margin-hub/tests/test_calc.py
```

Expected result: `428/428 checks passed`, plus fresh files in `tests/screenshots/`.

On a minimal Linux container, Chromium may need a font config and shared libraries. The run
used here:

```bash
FONTCONFIG_FILE=/path/to/fonts.conf \
LD_LIBRARY_PATH=/path/to/chromedeps/usr/lib/x86_64-linux-gnu \
python3 seller-margin-hub/tests/test_calc.py
```

Screenshots produced:

| File | View |
| --- | --- |
| `desktop-01-home.png` | 1440×1000 hero |
| `desktop-02/03/04-*.png` | each calculator |
| `desktop-05-faq.png` | FAQ |
| `desktop-06-full.png` | full page |
| `mobile-01-home.png` … `mobile-07-full.png` | 390×844 phone views incl. results and sources |

## Regenerating assets and pages

```bash
python3 tools/build_pages.py                        # the seven tool pages (run from the repo root)
python3 seller-margin-hub/tests/make_og_image.py    # og-cover.png + icon-512.png
```

## Browser support

Evergreen Chrome, Safari, Firefox and Edge. Uses `:has()` (segmented control), `<details>` and
`Intl.NumberFormat`; no polyfills, no external requests, no cookies, no analytics. The page
works from `file://` and offline after the first load.
