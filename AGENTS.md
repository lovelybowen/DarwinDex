# Repository Guidelines

<a id="darwindex"></a>
<a id="agent-skills"></a>
<a id="按任务读取"></a>
<a id="issue-tracker"></a><a id="triage-labels"></a><a id="domain-docs"></a>

## Project Structure

DarwinDex targets [1.0](docs/README.md#按版本查规格). Before behavior changes, check the issue, parent specification, decisions and acceptance cases. Consult [domain decisions](docs/agents/domain.md) for terminology and [maintenance rules](docs/maintenance.md) for documentation or conflicting requirements.

- `apps/` contains the API, player client (`h5`), admin console and website (`www`). Player assets live in `apps/h5/public/`.
- `packages/` holds contracts, design tokens, UI, AI and jobs. Check [module boundaries](docs/engineering/codebase-architecture.md) before features or refactors.
- `supabase/migrations/` holds schema changes. Follow the [regeneration steps](docs/engineering/local-development.md#修改与复验) for database types, contracts and design tokens.

## Local Development

With Linux x64, Node.js 22.22+ and Docker, run `npm ci` to install dependencies and `bash tests/local.sh --start` to start services and seed fixtures.

Run `source tests/local.sh` in each Bash terminal. Start each app separately.

```bash
npm run dev -w @darwindex/api
npm run dev -w @darwindex/h5 -- --hostname 127.0.0.1 --port 3000
```

## Coding Style

Use strict TypeScript, two-space indentation, PascalCase components and camelCase functions. Prettier uses single quotes, trailing commas, no semicolons and a 105-column target. Run `npm run lint` for ESLint and architecture checks, then `npm run typecheck`.

## Testing

- `npm test` runs Node tests matching `*.test.ts` in `apps/`, `packages/` and `tests/`. Cover affected behavior, including relevant permission failures, concurrency and migration upgrades.
- `npm run build` builds all four apps. Then run `npm run e2e` for Playwright scenarios in `tests/e2e/**/*.spec.ts`.

For UI or share images, read [DESIGN.md](DESIGN.md) and follow [visual verification](docs/engineering/visual-verification.md). Pause affected work if references are missing or conflicting. Baselines require human approval.

<a id="开发与交付"></a>
<a id="交付"></a>

## Commits and Pull Requests

Follow [branch and verification rules](docs/engineering/pr-verification.md). Start independent changes from current `origin/master`. Use `parallel/119-description` for single PRs targeting master. Follow recent Chinese commit subjects like `fix(admin): 修复分页 (#119)`.

Before pushing, run `bash ci/local.sh` and review the diff. Include the issue number in the PR title. Follow the [acceptance format](docs/agents/issue-tracker.md#acceptance) and [multi-PR checklist](docs/agents/issue-tracker.md#多-pr-交付清单). Document results and applicable screenshots. Avoid automatic closing keywords.

## Agent Instructions

Use Git for code and branches, `gh` and `gh api` for GitHub. Keep [triage](docs/agents/issue-tracker.md) read-only until development is requested. Obtain separate authorization for real model calls. Keep private designs, player media, credentials and signed URLs outside the repository.

After self-review, enable [squash auto-merge](docs/engineering/pr-verification.md#auto-merge) for your own PRs unless paused or evidence is incomplete. Verify acceptance and issue closure after merge. Report local checks, CI, deployment and business acceptance separately.
