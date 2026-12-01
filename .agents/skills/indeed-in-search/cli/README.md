# indeed-in-cli

Search Indeed India (in.indeed.com) from the command line. Zero runtime dependencies.

```bash
bun run src/cli.ts search -q "python developer" --remote remote --jobage 7 --format table
bun run src/cli.ts --help
bun test        # offline tests
```

Search results only: job pages (`/viewjob`) are disallowed by robots.txt and never
fetched. See `../SKILL.md` and `../url-reference.md`. Personal use only.
