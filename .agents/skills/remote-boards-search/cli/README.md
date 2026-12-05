# remote-boards-cli

Remote jobs from **Himalayas**, **Remotive**, **RemoteOK**, **Jobicy**, **Arbeitnow**, **We Work Remotely** and **Working Nomads**, filtered to postings open
to candidates in a given country (default India). Zero runtime dependencies.

```bash
bun run src/cli.ts search -q "python" --format table
bun run src/cli.ts detail remotive:1680495 --format plain
bun run src/cli.ts --help
```

`bun install` only pulls TypeScript dev types. Tests are offline:

```bash
bun test
```

See `../SKILL.md` for flags and eligibility labels, and `../url-reference.md` for
endpoints and each board's terms. Personal use only: credit and link back to each board.
