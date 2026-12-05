// One adapter per remote-job board. Each turns the board's public API into the
// shared Job shape. See url-reference.md for endpoints, fields and terms.

import {
  classifyEligibility,
  decodeHtmlEntities,
  htmlToText,
  httpGet,
  jsonGet,
  matchesQuery,
  repairMojibake,
  type Eligibility,
} from "./helpers.js"

export type SourceName = "himalayas" | "remotive" | "remoteok" | "jobicy" | "arbeitnow" | "weworkremotely" | "workingnomads"
export const SOURCES: SourceName[] = ["himalayas", "remotive", "remoteok", "jobicy", "arbeitnow", "weworkremotely", "workingnomads"]

export interface Job {
  id: string // "<source>:<native id>" - pass as-is to `detail`
  source: SourceName
  title: string
  company: string | null
  location: string | null // the board's own location / restriction text
  eligibility: Eligibility
  date: string | null // ISO 8601
  url: string
  employmentType: string | null
  salary: string | null
  tags: string[]
  excerpt: string | null
  description?: string | null
}

export interface SourceQuery {
  query?: string
  country: string
  page: number
}

const EXCERPT_LEN = 280

function excerpt(text: string | null): string | null {
  if (!text) return null
  const flat = text.replace(/\s+/g, " ").trim()
  return flat.length > EXCERPT_LEN ? flat.slice(0, EXCERPT_LEN - 1) + "…" : flat
}

function isoFromEpoch(sec: number | string | null | undefined): string | null {
  const n = typeof sec === "string" ? Number(sec) : sec
  if (!n || !Number.isFinite(n)) return null
  return new Date(n * 1000).toISOString()
}

function salaryRange(min: unknown, max: unknown, currency?: unknown, period?: unknown): string | null {
  const lo = typeof min === "number" && min > 0 ? min : null
  const hi = typeof max === "number" && max > 0 ? max : null
  if (!lo && !hi) return null
  const cur = typeof currency === "string" && currency ? currency + " " : ""
  const per = typeof period === "string" && period ? ` / ${period}` : ""
  const fmt = (n: number) => n.toLocaleString("en-US")
  return `${cur}${lo ? fmt(lo) : "?"}–${hi ? fmt(hi) : "?"}${per}`
}

// ---------------------------------------------------------------- Himalayas
// https://himalayas.app/jobs/api/search - server-side keyword + "hires from
// country" filter, 20 per page, pagination documented in the API response.

interface HimalayasJob {
  title: string
  excerpt?: string
  companyName?: string
  employmentType?: string
  minSalary?: number | null
  maxSalary?: number | null
  salaryPeriod?: string | null
  currency?: string | null
  seniority?: string[]
  locationRestrictions?: string[]
  categories?: string[]
  description?: string
  pubDate?: number
  applicationLink?: string
  guid: string
}

function himalayasCountryParam(country: string): string {
  // The API expects a country name with an initial capital ("India").
  return country.trim().replace(/\b\w/g, (ch) => ch.toUpperCase())
}

function fromHimalayas(j: HimalayasJob, country: string, withDescription: boolean): Job {
  const restrictions = j.locationRestrictions ?? []
  const text = htmlToText(j.description)
  return {
    id: `himalayas:${j.guid.replace(/^https?:\/\/himalayas\.app\//, "")}`,
    source: "himalayas",
    title: j.title,
    company: j.companyName ?? null,
    location: restrictions.length ? restrictions.join(", ") : "Worldwide",
    // Himalayas leaves locationRestrictions empty for jobs open to anywhere.
    eligibility: restrictions.length ? classifyEligibility(restrictions, country) : "worldwide",
    date: isoFromEpoch(j.pubDate),
    url: j.guid,
    employmentType: j.employmentType ?? null,
    salary: salaryRange(j.minSalary, j.maxSalary, j.currency, j.salaryPeriod),
    tags: [...(j.seniority ?? []), ...(j.categories ?? [])],
    excerpt: excerpt(j.excerpt ?? text),
    ...(withDescription ? { description: text } : {}),
  }
}

async function searchHimalayas(q: SourceQuery): Promise<Job[]> {
  const params = new URLSearchParams()
  if (q.query) params.set("q", q.query)
  params.set("country", himalayasCountryParam(q.country))
  if (q.page > 1) params.set("page", String(q.page))
  const data = await jsonGet<{ jobs?: HimalayasJob[] }>(`https://himalayas.app/jobs/api/search?${params}`)
  return (data?.jobs ?? []).map((j) => fromHimalayas(j, q.country, false))
}

// ----------------------------------------------------------------- Remotive
// https://remotive.com/api/remote-jobs - the public feed is small and delayed.
// robots.txt disallows `search=` URLs, so the whole feed is fetched (cached)
// and filtered here. Remotive's terms: personal use, link back, don't resubmit
// their jobs to other job sites.

interface RemotiveJob {
  id: number
  url: string
  title: string
  company_name?: string
  category?: string
  tags?: string[]
  job_type?: string
  publication_date?: string
  candidate_required_location?: string
  salary?: string
  description?: string
}

const REMOTIVE_FEED = "https://remotive.com/api/remote-jobs"

function fromRemotive(j: RemotiveJob, country: string, withDescription: boolean): Job {
  const loc = j.candidate_required_location?.trim() || ""
  const text = htmlToText(j.description)
  return {
    id: `remotive:${j.id}`,
    source: "remotive",
    title: j.title,
    company: j.company_name ?? null,
    location: loc || null,
    eligibility: classifyEligibility(loc ? loc.split(/[,;/]/) : [], country),
    date: j.publication_date ? new Date(j.publication_date + (j.publication_date.endsWith("Z") ? "" : "Z")).toISOString() : null,
    url: j.url,
    employmentType: j.job_type?.replace(/_/g, " ") ?? null,
    salary: j.salary?.trim() || null,
    tags: [...(j.category ? [j.category] : []), ...(j.tags ?? [])],
    excerpt: excerpt(text),
    ...(withDescription ? { description: text } : {}),
  }
}

async function remotiveFeed(): Promise<RemotiveJob[]> {
  const data = await jsonGet<{ jobs?: RemotiveJob[] }>(REMOTIVE_FEED)
  return data?.jobs ?? []
}

async function searchRemotive(q: SourceQuery): Promise<Job[]> {
  if (q.page > 1) return [] // single feed, no pages
  const jobs = await remotiveFeed()
  return jobs
    .filter((j) => matchesQuery(q.query, j.title, j.company_name, j.category, (j.tags ?? []).join(" ")))
    .map((j) => fromRemotive(j, q.country, false))
}

// ----------------------------------------------------------------- RemoteOK
// https://remoteok.com/api - element 0 is the legal notice (link back and
// credit "Remote OK"). `location` is often the employer's base, not who may
// apply, so blank values are "unspecified" rather than assumed worldwide.

interface RemoteOkJob {
  id?: string | number
  slug?: string
  epoch?: number
  date?: string
  company?: string
  position?: string
  tags?: string[]
  description?: string
  location?: string
  salary_min?: number
  salary_max?: number
  url?: string
  legal?: string
}

const REMOTEOK_FEED = "https://remoteok.com/api"

function fromRemoteOk(j: RemoteOkJob, country: string, withDescription: boolean): Job {
  const loc = repairMojibake(j.location ?? "")!.replace(/,\s*$/, "").trim()
  const text = htmlToText(repairMojibake(j.description))
  return {
    id: `remoteok:${j.id}`,
    source: "remoteok",
    title: repairMojibake(j.position) ?? "(untitled)",
    company: repairMojibake(j.company),
    location: loc || null,
    eligibility: classifyEligibility(loc ? [loc] : [], country),
    date: j.date ? new Date(j.date).toISOString() : isoFromEpoch(j.epoch),
    url: j.url || `https://remoteok.com/remote-jobs/${j.slug ?? j.id}`,
    employmentType: null,
    salary: salaryRange(j.salary_min, j.salary_max, "USD", "year"),
    tags: j.tags ?? [],
    excerpt: excerpt(text),
    ...(withDescription ? { description: text } : {}),
  }
}

async function remoteOkFeed(): Promise<RemoteOkJob[]> {
  const data = await jsonGet<RemoteOkJob[]>(REMOTEOK_FEED)
  return (data ?? []).filter((j) => j && !j.legal && j.id !== undefined)
}

async function searchRemoteOk(q: SourceQuery): Promise<Job[]> {
  if (q.page > 1) return [] // single feed, no pages
  const jobs = await remoteOkFeed()
  return jobs
    .filter((j) => matchesQuery(q.query, j.position, j.company, (j.tags ?? []).join(" ")))
    .map((j) => fromRemoteOk(j, q.country, false))
}

// ------------------------------------------------------------------- Jobicy
// https://jobicy.com/api/v2/remote-jobs - public JSON API. Terms: credit Jobicy
// with a direct link and send applicants to the original job URL. The newest
// 100 jobs are fetched, plus the newest 100 tagged for India, and filtered here.

interface JobicyJob {
  id: number | string
  url: string
  jobTitle: string
  companyName?: string
  jobIndustry?: string[] | string
  jobType?: string[] | string
  jobGeo?: string
  jobLevel?: string
  jobExcerpt?: string
  jobDescription?: string
  pubDate?: string
  annualSalaryMin?: number
  annualSalaryMax?: number
  salaryCurrency?: string
}

const JOBICY_FEEDS = [
  "https://jobicy.com/api/v2/remote-jobs?count=100",
  "https://jobicy.com/api/v2/remote-jobs?count=100&geo=india",
]

function asList(v: string[] | string | undefined): string[] {
  if (!v) return []
  return Array.isArray(v) ? v : [v]
}

function fromJobicy(j: JobicyJob, country: string, withDescription: boolean): Job {
  const geo = decodeHtmlEntities(j.jobGeo ?? "").trim()
  const text = htmlToText(j.jobDescription)
  return {
    id: `jobicy:${j.id}`,
    source: "jobicy",
    title: decodeHtmlEntities(j.jobTitle),
    company: j.companyName ? decodeHtmlEntities(j.companyName) : null,
    location: geo || null,
    eligibility: classifyEligibility(geo ? geo.split(/[,;/]/) : [], country),
    date: j.pubDate ? new Date(j.pubDate).toISOString() : null,
    url: j.url,
    employmentType: asList(j.jobType).join(", ") || null,
    salary: salaryRange(j.annualSalaryMin, j.annualSalaryMax, j.salaryCurrency, "year"),
    tags: [...(j.jobLevel ? [j.jobLevel] : []), ...asList(j.jobIndustry).map(decodeHtmlEntities)],
    excerpt: excerpt(j.jobExcerpt ? decodeHtmlEntities(j.jobExcerpt) : text),
    ...(withDescription ? { description: text } : {}),
  }
}

async function jobicyFeed(): Promise<JobicyJob[]> {
  const seen = new Set<string>()
  const out: JobicyJob[] = []
  for (const url of JOBICY_FEEDS) {
    const data = await jsonGet<{ jobs?: JobicyJob[] }>(url)
    for (const j of data?.jobs ?? []) {
      if (seen.has(String(j.id))) continue
      seen.add(String(j.id))
      out.push(j)
    }
  }
  return out
}

async function searchJobicy(q: SourceQuery): Promise<Job[]> {
  if (q.page > 1) return []
  const jobs = await jobicyFeed()
  return jobs
    .filter((j) => matchesQuery(q.query, j.jobTitle, j.companyName, asList(j.jobIndustry).join(" ")))
    .map((j) => fromJobicy(j, q.country, false))
}

// ---------------------------------------------------------------- Arbeitnow
// https://www.arbeitnow.com/api/job-board-api - free public API (link back,
// don't abuse). Mostly Europe-based jobs; only those flagged remote are kept.
// Page 1 holds the newest 300, updated hourly.

interface ArbeitnowJob {
  slug: string
  company_name?: string
  title: string
  description?: string
  remote?: boolean
  url: string
  tags?: string[]
  job_types?: string[]
  location?: string
  created_at?: number
}

const ARBEITNOW_FEED = "https://www.arbeitnow.com/api/job-board-api"

function fromArbeitnow(j: ArbeitnowJob, country: string, withDescription: boolean): Job {
  const loc = (j.location ?? "").trim()
  const text = htmlToText(j.description)
  return {
    id: `arbeitnow:${j.slug}`,
    source: "arbeitnow",
    title: j.title,
    company: j.company_name ?? null,
    location: loc || null,
    eligibility: classifyEligibility(loc && !/^(remote( job)?)$/i.test(loc) ? [loc] : [], country),
    date: isoFromEpoch(j.created_at),
    url: j.url,
    employmentType: (j.job_types ?? []).join(", ") || null,
    salary: null,
    tags: j.tags ?? [],
    excerpt: excerpt(text),
    ...(withDescription ? { description: text } : {}),
  }
}

async function arbeitnowFeed(): Promise<ArbeitnowJob[]> {
  const data = await jsonGet<{ data?: ArbeitnowJob[] }>(ARBEITNOW_FEED)
  return (data?.data ?? []).filter((j) => j.remote === true)
}

async function searchArbeitnow(q: SourceQuery): Promise<Job[]> {
  if (q.page > 1) return []
  const jobs = await arbeitnowFeed()
  return jobs
    .filter((j) => matchesQuery(q.query, j.title, j.company_name, (j.tags ?? []).join(" ")))
    .map((j) => fromArbeitnow(j, q.country, false))
}

// ---------------------------------------------------------- We Work Remotely
// https://weworkremotely.com/remote-jobs.rss - public RSS feed of the newest
// jobs across categories. <region> holds who may apply ("Anywhere in the
// World", "USA Only", ...). Titles are "Company: Role".

interface WwrItem {
  title: string
  company: string | null
  region: string
  country: string
  category: string
  type: string
  link: string
  pubDate: string
  description: string
}

const WWR_FEED = "https://weworkremotely.com/remote-jobs.rss"

function xmlTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))
  if (!m) return ""
  return m[1].replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1").trim()
}

export function parseWwrRss(xml: string): WwrItem[] {
  const items: WwrItem[] = []
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const b = m[1]
    const raw = decodeHtmlEntities(xmlTag(b, "title"))
    const i = raw.indexOf(": ")
    items.push({
      title: i > 0 ? raw.slice(i + 2) : raw,
      company: i > 0 ? raw.slice(0, i) : null,
      region: decodeHtmlEntities(xmlTag(b, "region")),
      country: decodeHtmlEntities(xmlTag(b, "country")),
      category: decodeHtmlEntities(xmlTag(b, "category")),
      type: decodeHtmlEntities(xmlTag(b, "type")),
      link: xmlTag(b, "link") || xmlTag(b, "guid"),
      pubDate: xmlTag(b, "pubDate"),
      description: decodeHtmlEntities(xmlTag(b, "description")),
    })
  }
  return items
}

function wwrId(link: string): string {
  return link.replace(/^https?:\/\/(www\.)?weworkremotely\.com\/remote-jobs\//i, "").replace(/[?#].*$/, "")
}

function fromWwr(j: WwrItem, country: string, withDescription: boolean): Job {
  const where = [j.region, j.country].filter(Boolean)
  const text = htmlToText(j.description)
  return {
    id: `weworkremotely:${wwrId(j.link)}`,
    source: "weworkremotely",
    title: j.title,
    company: j.company,
    location: where.join(", ") || null,
    eligibility: classifyEligibility(where.flatMap((w) => w.split(/[,;/]/)), country),
    date: j.pubDate ? new Date(j.pubDate).toISOString() : null,
    url: j.link,
    employmentType: j.type || null,
    salary: null,
    tags: j.category ? [j.category] : [],
    excerpt: excerpt(text),
    ...(withDescription ? { description: text } : {}),
  }
}

async function wwrFeed(): Promise<WwrItem[]> {
  const xml = await httpGet(WWR_FEED, "application/rss+xml, application/xml;q=0.9, */*;q=0.8")
  return xml ? parseWwrRss(xml) : []
}

async function searchWwr(q: SourceQuery): Promise<Job[]> {
  if (q.page > 1) return []
  const jobs = await wwrFeed()
  return jobs.filter((j) => matchesQuery(q.query, j.title, j.company, j.category)).map((j) => fromWwr(j, q.country, false))
}

// ------------------------------------------------------------ Working Nomads
// https://www.workingnomads.com/api/exposed_jobs/ - public JSON feed (a free
// sample of their listings; applying is free). Only the free feed is used.

interface WorkingNomadsJob {
  url: string
  title: string
  description?: string
  company_name?: string
  category_name?: string
  tags?: string
  location?: string
  pub_date?: string
}

const WORKINGNOMADS_FEED = "https://www.workingnomads.com/api/exposed_jobs/"

function wnId(url: string): string {
  const m = url.match(/\/job\/go\/(\d+)/)
  return m ? m[1] : url
}

function fromWorkingNomads(j: WorkingNomadsJob, country: string, withDescription: boolean): Job {
  const loc = (j.location ?? "").trim()
  const text = htmlToText(j.description)
  return {
    id: `workingnomads:${wnId(j.url)}`,
    source: "workingnomads",
    title: j.title,
    company: j.company_name ?? null,
    location: loc || null,
    eligibility: classifyEligibility(loc ? loc.split(/[,;/]/) : [], country),
    date: j.pub_date ? new Date(j.pub_date).toISOString() : null,
    url: j.url,
    employmentType: null,
    salary: null,
    tags: [...(j.category_name ? [j.category_name] : []), ...(j.tags ? j.tags.split(",").map((t) => t.trim()) : [])],
    excerpt: excerpt(text),
    ...(withDescription ? { description: text } : {}),
  }
}

async function workingNomadsFeed(): Promise<WorkingNomadsJob[]> {
  return (await jsonGet<WorkingNomadsJob[]>(WORKINGNOMADS_FEED)) ?? []
}

async function searchWorkingNomads(q: SourceQuery): Promise<Job[]> {
  if (q.page > 1) return []
  const jobs = await workingNomadsFeed()
  return jobs
    .filter((j) => matchesQuery(q.query, j.title, j.company_name, j.category_name, j.tags))
    .map((j) => fromWorkingNomads(j, q.country, false))
}

// ------------------------------------------------------------------ dispatch

export async function searchSource(name: SourceName, q: SourceQuery): Promise<Job[]> {
  switch (name) {
    case "himalayas":
      return searchHimalayas(q)
    case "remotive":
      return searchRemotive(q)
    case "remoteok":
      return searchRemoteOk(q)
    case "jobicy":
      return searchJobicy(q)
    case "arbeitnow":
      return searchArbeitnow(q)
    case "weworkremotely":
      return searchWwr(q)
    case "workingnomads":
      return searchWorkingNomads(q)
  }
}

/** Look up one job by its "<source>:<native id>" id (or a board URL). */
export async function fetchDetail(rawId: string, country: string): Promise<Job | null> {
  const id = rawId.trim()
  let source: SourceName | null = null
  let native = id

  const prefixed = id.match(/^(himalayas|remotive|remoteok|jobicy|arbeitnow|weworkremotely|workingnomads):(.+)$/i)
  if (prefixed) {
    source = prefixed[1].toLowerCase() as SourceName
    native = prefixed[2]
  } else if (/^https?:\/\/(www\.)?himalayas\.app\//i.test(id)) {
    source = "himalayas"
    native = id.replace(/^https?:\/\/(www\.)?himalayas\.app\//i, "").split("?")[0]
  } else if (/^https?:\/\/(www\.)?remotive\.com\//i.test(id)) {
    source = "remotive"
  } else if (/^https?:\/\/(www\.)?remoteok\.com\//i.test(id)) {
    source = "remoteok"
  } else if (/^https?:\/\/(www\.)?jobicy\.com\//i.test(id)) {
    source = "jobicy"
  } else if (/^https?:\/\/(www\.)?arbeitnow\.com\//i.test(id)) {
    source = "arbeitnow"
  } else if (/^https?:\/\/(www\.)?weworkremotely\.com\//i.test(id)) {
    source = "weworkremotely"
    native = wwrId(id)
  } else if (/^https?:\/\/(www\.)?workingnomads\.com\//i.test(id)) {
    source = "workingnomads"
    native = wnId(id)
  }
  if (!source) return null

  if (source === "jobicy") {
    const hit = (await jobicyFeed()).find((j) => String(j.id) === native || j.url === native)
    return hit ? fromJobicy(hit, country, true) : null
  }
  if (source === "arbeitnow") {
    const hit = (await arbeitnowFeed()).find((j) => j.slug === native || j.url === native)
    return hit ? fromArbeitnow(hit, country, true) : null
  }
  if (source === "weworkremotely") {
    const hit = (await wwrFeed()).find((j) => wwrId(j.link) === native)
    return hit ? fromWwr(hit, country, true) : null
  }
  if (source === "workingnomads") {
    const hit = (await workingNomadsFeed()).find((j) => wnId(j.url) === native)
    return hit ? fromWorkingNomads(hit, country, true) : null
  }

  if (source === "remotive") {
    const jobs = await remotiveFeed()
    const hit = jobs.find((j) => String(j.id) === native || j.url === native)
    return hit ? fromRemotive(hit, country, true) : null
  }
  if (source === "remoteok") {
    const jobs = await remoteOkFeed()
    const hit = jobs.find(
      (j) => String(j.id) === native || j.url?.toLowerCase() === native.toLowerCase() || native.toLowerCase().endsWith(`-${j.id}`),
    )
    return hit ? fromRemoteOk(hit, country, true) : null
  }
  // Himalayas: the guid path is companies/<company>/jobs/<slug>. Search by the
  // slug's words within the company and match the guid exactly.
  const m = native.match(/^companies\/([^/]+)\/jobs\/([^/?#]+)/)
  if (!m) return null
  const words = m[2].replace(/-\d+$/, "").replace(/-/g, " ")
  const target = `https://himalayas.app/${m[0]}`
  // The slug's words alone can rank the job past page 1, so also try with the
  // country filter, and the first three pages of each (documented API paging).
  for (const withCountry of [false, true]) {
    for (let page = 1; page <= 3; page++) {
      const params = new URLSearchParams({ q: words })
      if (withCountry) params.set("country", himalayasCountryParam(country))
      if (page > 1) params.set("page", String(page))
      const data = await jsonGet<{ jobs?: HimalayasJob[] }>(`https://himalayas.app/jobs/api/search?${params}`)
      const jobs = data?.jobs ?? []
      const hit = jobs.find((j) => j.guid === target)
      if (hit) return fromHimalayas(hit, country, true)
      if (jobs.length < 20) break // last page
    }
  }
  return null
}
