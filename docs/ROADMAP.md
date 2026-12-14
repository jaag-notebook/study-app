# Roadmap — study-app

Start small. Build one piece that proves the idea, use it, then decide what's next.

## Version 1 — the core loop (building now)
> Paste a YouTube link → Gemini makes concepts + cards with timestamps → review them in the web app.

**In scope**
- Web app (Expo, web target)
- Supabase: database + one Edge Function
- Gemini API (cloud) for video → concepts + cards
- Spaced-repetition review (FSRS) with "Reopen at 14:30" links

**Steps**
- [x] Expo app in `apps/mobile` running in the browser
- [x] First PR merged (branch → PR → merge)
- [x] CI: GitHub Actions on PRs (install, typecheck, test)
- [x] Supabase project + migrations: sources, concepts, cards, reviews (+ RLS)
- [ ] Edge Function: YouTube URL → Gemini → concepts + cards saved
- [ ] Library screen (videos + status)
- [ ] Video detail screen (concepts with timestamp links)
- [ ] Review screen with FSRS
- [ ] Use it for 2 weeks on real videos

## Later — add only when there's a reason
| Feature | Add it when I notice… |
|---|---|
| Local models (Whisper, Ollama) | Gemini costs bother me, or I want everything private |
| PDFs, web pages, ebooks | I keep wishing I could add my textbook |
| Tutor + contradictions between sources | Flashcards feel too shallow |
| Teach-back, scenarios, Project mode | I remember concepts but can't apply them |
| MCP server for Claude | I want to ask Claude about my library |
| iPhone app | I want to review away from my PC |
| Team setup (rulesets, board, CODEOWNERS) | Friends join |
| Crypto accountability stake (last) | I keep skipping reviews |
