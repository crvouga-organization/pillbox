# Pillbox engineering

Read `build-pillbox-overnight.md` for the acceptance criteria and `README.md` for the runtime and publishing contracts.

- Keep validation and image publication in this repository. Only the publish job may write packages. Use its GitHub job token to publish the smoke-tested image under this repository’s GHCR path after validation on main.
- Keep hosting, production schema changes and runtime credentials separate from image publication. No deployment hooks or external project guides.
- Run `npm run check` to verify workflow independence. Announcer regeneration is optional and takes `ELEVEN_LABS_API_KEY` only from the process environment.
- No versioned database migrations or migration directories. Atlas declarative schema operations only. `db/schema.sql` is authoritative.
- Use an isolated Pillbox database. Tests must write only to disposable PostgreSQL.
- Pure simulation stays in `pillbox-core`; no IO/rendering/database in a tick.
- Validate authoritative rules and hostile input, and add meaningful regression tests for gameplay changes.
- Formatting, clippy with warnings denied, native tests, both WASM builds, network acceptance, Atlas zero-drift and container smoke are the intended validation gates.
- Preserve the user's PR attestation preference: inspect evidence and update truthful claims autonomously. Leave unsupported claims unchecked and record exact blockers; never fabricate proof or bypass a gate.
