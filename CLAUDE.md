# Working notes for Claude

## End every task with a short "Review" footer
When a request is finished (building, fixing code, a question that took real work), end the reply with:

**Review**
- **Done:** one line on what changed or what the answer was, and whether it was tested.
- **Next improvements:** one to three concrete suggestions, most valuable first. Say "none worth doing" if that is true.
- **Risks / open items:** anything unverified, skipped or waiting on the user's decision.
- **Effort:** small, medium or large, as an estimate of work done. Never write token counts or dollar amounts yourself.

Exact token and cost figures come from the Stop hook (`.claude/hooks/session-stats.js`), which reads Claude Code's own records. If the user asks for numbers, point to that line or to `/cost`; do not estimate them.

Skip the footer for one-line answers and casual chat.

## Project rules
- Build on the branch named in the session, push, and verify on the Vercel preview. Never merge to `staging` or `main` unless the user says so explicitly. Merges are fast-forward only.
- Run `npm test` before pushing changes to `api/` or `chat.js`.
