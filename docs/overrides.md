# Overrides ledger

Root `package.json` `overrides` starts empty. Every future pin gets an entry
here with its rationale and revisit trigger (NAV-001, Disciplines) — JSON
cannot carry comments, so this ledger is the comment. An override that
outlives its advisory becomes silent version skew; each entry names when it
can go.

| Dependency | Pinned to | Advisory | Revisit trigger |
|---|---|---|---|
| `@esbuild-kit/core-utils > esbuild` | `0.25.12` | GHSA-67mh-4wv8-2f99 (development-server CORS) | Remove when Drizzle's legacy loader no longer requires vulnerable esbuild. The scoped override retains Drizzle rather than accepting npm's suggested downgrade. Verified with local SQLite example schema generation; no database connection or migration application. |
| `fflate` | `0.7.5` | GHSA-px8p-9vwx-vf98 (malformed ZIP64 loop) | Remove when Satori and its font-parser dependency resolve a patched version themselves. Patch-level override verified through Prevent build and Workers rendering. |
