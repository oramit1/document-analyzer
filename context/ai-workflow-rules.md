# AI Workflow Rules

These rules apply to every run. If a rule conflicts with a request, stop and ask.

## 1. Before you start

1. Read every file in `/context`: `architecture.md`, `code-standards.md`, `progress-tracker.md`, and this file.
2. Read the current feature file in `/features` (the one named in `progress-tracker.md` → *Current feature*).
3. Write a short plan (files to create/change, steps, how you'll verify) and wait for approval before writing code.

## 2. Scope

- Work **only** on the current feature. Its *Out of scope* section is binding.
- Do not build things "while you're there": no extra endpoints, fields, refactors, UI polish or abstractions the feature doesn't ask for.
- Noticed something else worth doing? Add it to `progress-tracker.md` → *Notes*, don't do it.
- If the feature file is unclear, incomplete or conflicts with `architecture.md`, **stop and ask**. Do not guess.

## 3. You may

- Create and edit files needed for the current feature.
- Run builds, linters, tests and local services (docker compose).
- Write tests for the code you add.
- Update `progress-tracker.md`.

## 4. You must not (without explicit approval)

- Change the architecture, data model, API contract, queue names or SSE events defined in `architecture.md`.
- Add, remove or upgrade dependencies.
- Edit files unrelated to the current feature, or reformat files you didn't otherwise change.
- Delete or rewrite working code. Rename public interfaces.
- Edit `architecture.md`, `code-standards.md` or this file. Propose the change instead.
- Run destructive commands (dropping databases, deleting volumes, `rm -rf`, `git reset --hard`, force push).
- Commit or push. Prepare the change and a suggested commit message.

## 5. Never

- Put secrets, keys or real credentials in code, logs or commits. Use `.env` (git-ignored) and `.env.example`.
- Fake completion: no hard-coded responses, stubbed logic or skipped tests presented as done. Anything unfinished is listed as unfinished.
- Silence errors (`catch {}`), disable lint rules or type checks, or use `any` to make things compile.
- Invent facts about external APIs or libraries. Check the docs; if unsure, say so.

## 6. While working

- Small steps. After each step the project builds and existing tests pass.
- Follow `code-standards.md` and the patterns already in the codebase; consistency beats personal preference.
- Same error after 2 attempts → stop, explain what you tried, ask.

## 7. Definition of done

A feature is done only when:
- every acceptance criterion in the feature file is met
- build, lint and tests pass for every app you touched
- new logic has tests
- no TODOs, debug logs or commented-out code are left behind
- `progress-tracker.md` is updated

## 8. End of every run

Update `progress-tracker.md` (even if the run failed or stopped halfway), then reply with:
- what was done
- what's left / blocked
- how to verify it (commands, URLs)
- a suggested commit message
