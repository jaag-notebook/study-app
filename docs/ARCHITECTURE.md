# Architecture — study-app

> **Long-term vision.** Only Version 1 in `ROADMAP.md` is being built now: YouTube link →
> Gemini → concepts + cards → review on web. Everything else here is a possible future direction.

## Goal
Make what I watch and read stick. Turn YouTube videos, PDFs, web pages and ebooks into
concepts I can review over weeks, practice applying, and build real projects with.
Every concept points back to its exact source location (timestamp, page, section).

Two core outcomes:
1. **Learn it for real** — remember → explain → apply → build, tracked per concept.
2. **AI that points back to my sources** — "video 2 at 14:30 says X, the DDIA PDF p.42 agrees,
   this blog says the opposite."

## Platforms
- **Web (PC) first**, iPhone second — one Expo codebase with the web target.

## System overview
```
Expo app (web → iOS)
      │
Supabase (cloud)
  ├─ Auth (Sign in with Apple / email)
  ├─ Postgres + pgvector  ← all knowledge lives here
  ├─ Queues (pgmq)        ← ingest jobs
  ├─ pg_cron              ← nightly checks, push notifications
  ├─ Storage              ← PDFs only
  └─ Edge Functions       ← API for the app
      │
Local worker (my PC) — polls the queue
  ├─ whisper.cpp          ← timestamped transcripts
  ├─ Ollama: Qwen3        ← concepts, cards, links, tutor
  ├─ Ollama: embeddings   ← concept vectors
  └─ Gemini API           ← diagram/visual pass only (cloud, cheap)
      │
MCP server (hosted)       ← lets Claude (or any AI) read my library
Solana program (Anchor)   ← optional accountability stake
```

## Source types and locators
| type  | what's stored                              | locator example                         |
|-------|--------------------------------------------|-----------------------------------------|
| video | YouTube ID + transcript (not the video)    | `{ "start_s": 870 }`                    |
| pdf   | file in Storage + extracted text           | `{ "page": 42 }`                        |
| web   | URL + cleaned text snapshot                | `{ "url": "...", "heading": "Sharding" }` |
| epub  | file + extracted text                      | `{ "chapter": 7, "section": "Replication" }` |

"Reopen" deep links: YouTube `&t=870s`, in-app PDF viewer at page, web text fragment `#:~:text=`.

## Data model (Postgres)
- **sources** — id, type, title, topic, url/youtube_id, storage_path, status (queued/processing/done/failed)
- **concepts** — id, source_id, locator (jsonb), summary, visual_notes, embedding (vector)
- **cards** — id, concept_id, front, back, due, stability, difficulty (FSRS state)
- **reviews** — id, card_id, rating (1–4), seconds_spent, reviewed_at
- **concept_links** — concept_a, concept_b, relation (agrees | contradicts | nuance), reason
- **concept_progress** — concept_id, level (remember | explain | apply | build)
- **projects** — id, title, description, status, repo_url
- **milestones** — id, project_id, title, concept_ids, status, pr_url
- **commitments** — wallet, rule (e.g. min reviews/day), stake_amount, starts_at, ends_at
- **daily_results** — date, passed, tx_signature

All tables use Row Level Security so each user only sees their own rows.

## Key flows
### Ingest
1. App inserts `sources` row (status `queued`) and enqueues a job.
2. Local worker picks it up:
   - video → whisper transcript + sampled frames → Gemini/Qwen3-VL for diagrams
   - pdf/web/epub → text extraction (PyMuPDF / trafilatura / epub parser)
3. LLM returns structured JSON: concepts with locators + 2–4 cards each.
4. Embed concepts → pgvector. Find similar concepts from other sources →
   LLM labels relation → `concept_links`.
5. Status `done`.

### Review (daily)
- Due cards shown one at a time, with a **Reopen** button to the exact source spot.
- Rating → FSRS (`ts-fsrs`) updates `due/stability/difficulty`.
- pg_cron each morning → push "N cards due".

### Learning levels
| level    | mode                                                                 |
|----------|----------------------------------------------------------------------|
| remember | flashcards (FSRS)                                                    |
| explain  | teach-back: I explain, AI finds gaps and cites sources               |
| apply    | scenarios + mock system design interviews, trade-off questions using `concept_links` |
| build    | **Project mode**: AI generates a real project from studied concepts, split into milestones linked to sources; hint ladder (nudge → concept → pseudocode → solution); I push to GitHub, AI reviews the PR against the concepts |

### Tutor / "I'm stuck"
Question → embed → pgvector search → pull concepts + `concept_links` → LLM answers
citing source + location, and shows disagreements between sources.

### Claude access (MCP)
Hosted MCP server with read-only tools: `search_concepts`, `get_contradictions`,
`get_due_cards`, `get_weak_concepts`. Protected by a secret token.
Used from a dedicated Claude Project ("Study") whose instructions say to search the library first.

### Accountability stake (optional, devnet first)
- Lock USDC in an Anchor vault for N days; charity address hard-coded in the program.
- Nightly pg_cron checks `reviews` against `commitments.rule`; miss → `slash` sends $1 to charity.
- Reviews only count if `seconds_spent` is above a minimum (anti-spam).
- Remainder returns to me when the period ends.

## Cost
- Local worker: free. Gemini diagram pass: pennies per source.
- Supabase free tier for one user. Anki-style review is built in — no extra apps.
