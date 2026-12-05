// Offline unit tests for feed parsing: no network.
import { describe, expect, test } from "bun:test"
import { parseWwrRss } from "../src/sources.ts"

const RSS = `<?xml version="1.0"?><rss><channel>
<item>
  <title>Acme Corp: Junior Support Specialist</title>
  <region>Anywhere in the World</region>
  <country></country>
  <category>Customer Support</category>
  <type>Full-Time</type>
  <description>&lt;p&gt;Help customers &amp;amp; teams.&lt;/p&gt;</description>
  <pubDate>Fri, 05 Dec 2026 10:00:00 +0000</pubDate>
  <guid>https://weworkremotely.com/remote-jobs/acme-corp-junior-support-specialist</guid>
  <link>https://weworkremotely.com/remote-jobs/acme-corp-junior-support-specialist</link>
</item>
<item>
  <title>Beta: Ops: Coordinator</title>
  <region>USA Only</region>
  <link>https://weworkremotely.com/remote-jobs/beta-ops-coordinator</link>
</item>
</channel></rss>`

describe("parseWwrRss", () => {
  const items = parseWwrRss(RSS)
  test("reads every item", () => expect(items.length).toBe(2))
  test("splits company from title", () => {
    expect(items[0].company).toBe("Acme Corp")
    expect(items[0].title).toBe("Junior Support Specialist")
  })
  test("splits only on the first colon", () => {
    expect(items[1].company).toBe("Beta")
    expect(items[1].title).toBe("Ops: Coordinator")
  })
  test("keeps region and link", () => {
    expect(items[0].region).toBe("Anywhere in the World")
    expect(items[1].region).toBe("USA Only")
    expect(items[0].link).toContain("acme-corp-junior-support-specialist")
  })
  test("decodes the escaped HTML description", () => expect(items[0].description).toContain("<p>Help customers"))
})
