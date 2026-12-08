# SEO & AI discoverability

How stockholmswing.com gets found — by search engines and by AI assistants
(ChatGPT, Claude, Perplexity, Gemini). The on-site half is code in this repo;
the off-site half is a one-time operational checklist for the maintainer.

## On-site (implemented in this repo)

| Piece | Where | What it does |
|---|---|---|
| Sitemap | `src/app/sitemap.ts` → `/sitemap.xml` | Lists home, about, and upcoming event permalinks (ended events are excluded). Regenerated on each deploy. |
| Robots | `src/app/robots.ts` → `/robots.txt` | Allows all crawlers (including AI crawlers — deliberate, see below) and points to the sitemap. |
| Canonical URLs & indexing | `alternates.canonical` & `robots` metadata | Prevents duplicate-content dilution across URL variants; marks ended event permalinks `noindex, follow` while keeping them reachable for 30 days. |
| Internal linking | `EventCard.tsx`, `EventRow.tsx`, `EventPermalink.tsx` | Links every event listing directly to its permalink and cross-links upcoming series dates and same-venue events. |
| Structured data | `src/features/events/jsonld.ts` | `Organization` + `WebSite` nodes, schema.org `DanceEvent` (with `image` and structured fallback `description`), and `BreadcrumbList` embedded as JSON-LD. |
| Per-page metadata | `metadata` / `generateMetadata` exports | Unique, descriptive `<title>`, `<meta description>`, and OpenGraph tags per page. |
| `llms.txt` | `public/llms.txt` | Plain-language site summary for AI crawlers ([llmstxt.org](https://llmstxt.org) convention). |

Keep these in sync: a new page type needs a canonical, a sitemap entry, and
metadata — one of each, in English. See the language section below for why
there is no Swedish counterpart to any of them. Validate structured data after changes with
[Google's Rich Results Test](https://search.google.com/test/rich-results).

## Off-site checklist (maintainer, one-time)

A new domain is invisible until search engines are told about it and other
sites link to it. Roughly in order of impact:

1. **Google Search Console** — <https://search.google.com/search-console>.
   Verify the domain (DNS TXT record where the domain is registered, or via
   Vercel's Search Console integration), submit `https://stockholmswing.com/sitemap.xml`,
   then use *URL Inspection → Request indexing* on the homepage. This is the
   single biggest lever; without it a small new site can take months to be
   crawled.
2. **Bing Webmaster Tools** — <https://www.bing.com/webmasters>. Can import
   the verified Search Console property in one click. **Bing's index feeds
   DuckDuckGo and is a major retrieval source for ChatGPT and Copilot**, so
   this covers three of the surfaces we care about.
3. **Check nothing is blocking indexing.** On the *production* deployment,
   confirm `curl -sI https://stockholmswing.com` shows no `X-Robots-Tag: noindex`
   header (Vercel adds it to *preview* deployments only — if the apex domain is
   accidentally serving a preview branch, it will never be indexed). Also
   confirm Vercel "Deployment Protection" / password protection is off for
   production.
4. **Backlinks from places that already rank.** Search engines and AI models
   both learn about sites from links and mentions. Highest-value, all free:
   - Ask local organizers/studios whose events we list to link back to us.
   - Swing-dance event directories and wikis (e.g. swingplanit.com and
     similar), the r/SwingDancing subreddit wiki, local Facebook groups.
   - The GitHub repo already links to the site — keep that.
5. **AI assistant discoverability.** There is no submission form for chatbots;
   they learn from (a) their live web-search tools, which mostly ride on
   Bing/Google — covered by 1–2 — and (b) training crawls. Our `robots.txt`
   deliberately allows GPTBot, ClaudeBot, PerplexityBot, Google-Extended, etc.
   Do not block them: being crawlable and being *linked from pages they trust*
   (see 4) is the whole strategy. `public/llms.txt` gives them a canonical
   plain-language summary to quote.

## The site is English-only to crawlers, on purpose

Everything below assumes English queries, and that is the whole story: the site
has a Swedish interface, but it's a **client-side preference**, so nothing
Swedish exists at a URL a crawler can reach. There is no `/sv`, no `hreflang`,
and no Swedish entry in the sitemap — none of which is an oversight.

The trade was weighed and recorded in [`PROJECT.md`](PROJECT.md) §5: a second
prerendered tree is maintenance surface disproportionate to the value at this
size, and Stockholm's dancers reach the site through the community rather than
through Google. Issue #266 holds the closed write-up of what reversing it would
take, if a Swedish query set ever looks worth chasing.

So: don't add `hreflang` or Swedish sitemap entries to "fix" the gap. Either
they'd point at URLs that don't exist, or reversing the decision above is the
actual task.

## Expectations

For a niche local query set ("swing dance stockholm", "lindy hop stockholm"),
steps 1–3 typically get the site indexed within days and ranking within weeks;
AI assistants that use live search pick it up as soon as Bing/Google do.
Appearing in *training data* (so chatbots know the site without searching)
takes months and follows from the backlink work, not from anything in this
repo.
