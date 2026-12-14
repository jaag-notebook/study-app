# CLAUDE.md

Read `docs/ARCHITECTURE.md` and `docs/ROADMAP.md` before starting any task.

## About this project
A learning system: turn videos, PDFs, web pages and ebooks into concepts with exact source
locations, spaced-repetition review, deeper practice, and real build projects.
It's also my full-stack + CI/CD + team-workflow learning project.

## Current scope: Version 1 only
Build only what's in "Version 1" in `docs/ROADMAP.md`. Everything under "Later" is
undecided — don't build it, add dependencies for it, or design around it unless I ask.
`docs/ARCHITECTURE.md` describes the long-term vision, not the current plan.

## Stack (Version 1)
- `apps/mobile` — Expo (React Native + TypeScript), **web first**, iOS later
- `supabase/` — Postgres, migrations in repo, one Edge Function calling the Gemini API
- `.github/workflows/` — CI

## How to work with me
- I'm learning. **Explain why before each step**, not just what.
- Work **one roadmap item at a time**. Don't jump ahead or add features I didn't ask for.
- Ask before large or hard-to-undo changes (new dependencies, schema changes, deleting files).
- When I say "I'll write this part," give me guidance and hints, not the code.
- Don't skip steps when giving me commands to run — list every action.

## Git workflow
- Never commit to `main`. Use a branch per task: `feat/...`, `fix/...`, `chore/...`.
- Small commits with clear messages. Open a PR for every change.
- CI must pass before merge.

## Rules
- **Never commit secrets.** Keys go in `.env` (git-ignored) or GitHub Actions secrets.
- Database changes only through migrations in `supabase/migrations/`.
- Every table gets Row Level Security.
- TypeScript strict mode. Add tests for logic (FSRS scheduling, parsing, worker steps).
