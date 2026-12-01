# glassdoor-in-cli

Search Glassdoor India (glassdoor.co.in) from the command line, page 1 of results.
Zero runtime dependencies.

```bash
bun run src/cli.ts search -q "business analyst" --remote remote --jobage 7 --format table
bun run src/cli.ts --help
bun test        # offline tests
```

Job pages return 403 and paginated results are disallowed by robots.txt; neither is
fetched. See `../SKILL.md` and `../url-reference.md`. Personal use only.
