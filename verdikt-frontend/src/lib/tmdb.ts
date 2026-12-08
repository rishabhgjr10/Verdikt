/**
 * TMDB API helpers, image sanitizers, franchise grouping, and vote-to-verdict calculation.
 */

import { MediaItem, MediaType, Verdict } from "@/types/media";
import { bucketForDate, scheduleWindow, type ScheduleTimeline } from "@/lib/schedule-dates";

// Browser requests go through this site's /tmdb-api rewrite (see next.config.ts); server code calls TMDB directly
const TMDB_BASE_URL = typeof window === "undefined" ? "https://api.themoviedb.org/3" : "/tmdb-api";
/** TMDB image CDN via this site's rewrite; relative, so it works in server-rendered HTML too */
export const TMDB_IMG = "/tmdb-img";
/**
 * In the browser the key is added by the /tmdb-api rewrite on Vercel's servers (next.config.ts), so it is never
 * shipped to clients; only server-side calls, which go to TMDB directly, carry it themselves.
 */
const FALLBACK_TMDB_KEY = "801a93954c3a3f63f691e72f175cf265";
const ACTIVE_TMDB_KEY =
  process.env.TMDB_API_KEY ||
  process.env.NEXT_PUBLIC_TMDB_API_KEY ||
  FALLBACK_TMDB_KEY;

const TMDB_KEY_PARAM =
  typeof window === "undefined" ? `api_key=${ACTIVE_TMDB_KEY}&` : "";

export interface TmdbItem {
  id: number;
  title?: string;
  name?: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average: number;
  vote_count?: number;
  popularity?: number;
  media_type?: string;
  overview?: string;
  /** List/discover responses only */
  genre_ids?: number[];
  original_language?: string;
  /** Movie details only (minutes) */
  runtime?: number | null;
  /** Movie details only, e.g. "Released", "In Production", "Post Production", "Planned" */
  status?: string;
  belongs_to_collection?: {
    id: number;
    name: string;
    poster_path: string | null;
    backdrop_path: string | null;
  } | null;
}

export interface TmdbCollection {
  id: number;
  name: string;
  overview?: string;
  poster_path: string | null;
  backdrop_path: string | null;
  parts: TmdbItem[];
}

/** Ensure URLs are https and handle both full URLs and relative TMDB paths. */
export function sanitizeImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("http://")) return url.replace("http://", "https://");
  if (url.startsWith(`${TMDB_IMG}/`)) return url;
  if (url.startsWith("/")) return `${TMDB_IMG}/t/p/w500${url}`;
  return url;
}

/** For backdrop images, use w1280 if only a relative path is provided. */
export function sanitizeBackdropUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("http://")) return url.replace("http://", "https://");
  if (url.startsWith(`${TMDB_IMG}/`)) return url;
  if (url.startsWith("/")) return `${TMDB_IMG}/t/p/w1280${url}`;
  return url;
}

/**
 * 4-tier verdict conversion from TMDB vote_average:
 * > 8.2      -> Perfection
 * 7.0 - 8.2  -> Go For It
 * 5.5 - 6.9  -> Timepass
 * < 5.5      -> Skip
 */
export function voteToVerdict(vote: number): Verdict {
  if (vote > 8.2) return "PERFECTION";
  if (vote >= 7.0) return "GO_FOR_IT";
  if (vote >= 5.5) return "TIMEPASS";
  return "SKIP_IT";
}

/** A card's verdict: the members' consensus from the API when someone has reviewed it, else the audience rule */
export function cardVerdict(t: Parameters<typeof audienceVerdict>[0] & { consensus?: Verdict | null; mediaType?: string }, now = new Date()): Verdict | null {
  return t.consensus ?? (t.mediaType === "GAME" ? null : audienceVerdict(t, now));
}

/** Fewer votes than this and the average is noise (a 1991 cult film with a handful of 9s reads as Perfection) */
export const MIN_VERDICT_VOTES = 50;

/**
 * Not out yet anywhere: the release day hasn't started even at UTC+14, the first time zone to reach it. The API
 * gates verdicts with the same rule (ReviewService.requireReleased).
 */
export function isUnreleased(t: { releaseDate?: string | null; releaseYear?: number | null }, now = new Date()): boolean {
  const earliestToday = new Date(now.getTime() + 14 * 3_600_000).toISOString().slice(0, 10);
  if (t.releaseDate) return t.releaseDate.slice(0, 10) > earliestToday;
  return t.releaseYear != null && t.releaseYear > Number(earliestToday.slice(0, 4));
}

/**
 * The one audience-verdict rule for every card, row and page. null means "Not rated yet": no score, too few votes,
 * or not released. A missing voteCount means the source didn't report one, so only the average is checked.
 */
export function audienceVerdict(
  t: { voteAverage?: number | null; voteCount?: number | null; releaseDate?: string | null; releaseYear?: number | null },
  now = new Date()
): Verdict | null {
  if (t.voteAverage == null || t.voteAverage <= 0) return null;
  if (t.voteCount != null && t.voteCount < MIN_VERDICT_VOTES) return null;
  if (isUnreleased(t, now)) return null;
  return voteToVerdict(t.voteAverage);
}

/** Convert raw TMDB item into normalized Verdikt MediaItem with voteAverage attached. */
export function tmdbToMediaItem(
  item: TmdbItem,
  fallbackType: MediaType = "MOVIE"
): MediaItem & { popularity?: number } {
  const isTv =
    item.media_type === "tv" ||
    Boolean(item.first_air_date) ||
    fallbackType === "SERIES";
  const title = (item.title || item.name || "Untitled").trim();
  const dateStr = item.release_date || item.first_air_date || "";
  const year = dateStr ? parseInt(dateStr.substring(0, 4), 10) : null;
  const mediaType: MediaType = isTv ? "SERIES" : "MOVIE";

  return {
    id: `tmdb-${item.id}`,
    externalId: String(item.id),
    mediaType,
    title,
    releaseYear: Number.isNaN(year) ? null : year,
    coverImage: item.poster_path
      ? `${TMDB_IMG}/t/p/w500${item.poster_path}`
      : null,
    backdropImage: item.backdrop_path
      ? `${TMDB_IMG}/t/p/w1280${item.backdrop_path}`
      : null,
    description: item.overview || null,
    trailerUrl: null,
    creatorsJson: null,
    genresJson: null,
    platformsJson: null,
    voteAverage: item.vote_average ?? null,
    voteCount: item.vote_count ?? null,
    releaseDate: dateStr || null,
    popularity: item.popularity,
  };
}

/**
 * Extracts a normalized franchise root name from a title.
 * E.g., "Dune: Part Two" -> "dune"
 *       "Spider-Man: Brand New Day" -> "spider-man"
 *       "Avatar: Fire and Ash" -> "avatar"
 *       "Moana 2" -> "moana"
 */
export function extractFranchiseKey(title: string): string {
  let clean = title.toLowerCase().trim();
  // Split on subtitle delimiters (colon or hyphen/dash surrounded by spaces)
  clean = clean.split(/:\s*|\s+[\-\u2014]\s+/)[0].trim();
  // Strip sequel / part indicators
  clean = clean.replace(/\b(part|chapter|vol|volume|episode|season)\s+([0-9]+|[ivx]+)\b/gi, "").trim();
  // Strip trailing numbers or Roman numerals (e.g. "Moana 2" -> "moana")
  clean = clean.replace(/\s+([0-9]+|[ivx]+)$/gi, "").trim();
  return clean || title.toLowerCase().trim();
}

/**
 * Smart Franchise Deduplication:
 * Groups incoming titles by franchise key and retains ONLY the single highest-rated
 * or most popular entry per franchise in the discovery shelf.
 */
export function deduplicateFranchises<
  T extends {
    id?: string | number;
    externalId?: string;
    title?: string;
    voteAverage?: number | null;
    popularity?: number;
  }
>(items: T[]): T[] {
  const franchiseGroups = new Map<string, T>();

  for (const item of items) {
    const title = (item.title || "").trim();
    if (!title) continue;

    const franchiseKey = extractFranchiseKey(title);
    const existing = franchiseGroups.get(franchiseKey);

    if (!existing) {
      franchiseGroups.set(franchiseKey, item);
    } else {
      // Compare quality: higher vote score wins, tie-break with popularity
      const existingVote = existing.voteAverage ?? 0;
      const currentVote = item.voteAverage ?? 0;
      const existingPop = existing.popularity ?? 0;
      const currentPop = item.popularity ?? 0;

      const existingRank = existingVote * 10 + Math.log10(existingPop + 1);
      const currentRank = currentVote * 10 + Math.log10(currentPop + 1);

      if (currentRank > existingRank) {
        franchiseGroups.set(franchiseKey, item);
      }
    }
  }

  return Array.from(franchiseGroups.values());
}

/** Standard deduplication by ID and exact normalized title. */
export function deduplicateMedia<
  T extends { id?: string | number; externalId?: string; title?: string }
>(items: T[]): T[] {
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();

  return items.filter((item) => {
    const rawId = String(item.externalId || item.id || "");
    const rawTitle = (item.title || "").toLowerCase().trim();

    if (!rawTitle) return false;
    if (rawId && seenIds.has(rawId)) return false;
    if (seenTitles.has(rawTitle)) return false;

    if (rawId) seenIds.add(rawId);
    seenTitles.add(rawTitle);
    return true;
  });
}

// ── In-Memory TMDB Cache & Resilient Timeout Fetcher ────────────────────────
const tmdbMemoryCache = new Map<string, { data: unknown; expiry: number }>();

export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 5000
): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: options.signal ?? controller.signal,
    });
    return res;
  } finally {
    clearTimeout(id);
  }
}

async function cachedFetchJson<T>(url: string, ttlMs = 15 * 60 * 1000): Promise<T | null> {
  const cached = tmdbMemoryCache.get(url);
  if (cached && cached.expiry > Date.now()) {
    return cached.data as T;
  }
  try {
    const res = await fetchWithTimeout(url, {}, 5000);
    if (!res.ok) return null;
    const data = await res.json();
    tmdbMemoryCache.set(url, { data, expiry: Date.now() + ttlMs });
    return data as T;
  } catch (err) {
    // Path only: on the server the query string carries the API key
    console.warn(`TMDB request timed out or failed: ${url.split("?")[0]}`, err);
    return null;
  }
}

/** Fetch trending movies of the day from TMDB */
export async function fetchTrendingMovies(): Promise<TmdbItem[]> {
  const data = await cachedFetchJson<{ results?: TmdbItem[] }>(
    `${TMDB_BASE_URL}/trending/movie/day?${TMDB_KEY_PARAM}language=en-US`
  );
  if (!data?.results) return [];
  return data.results.map((m: TmdbItem) => ({
    ...m,
    media_type: "movie",
  }));
}

/** Fetch trending TV shows of the day from TMDB */
export async function fetchTrendingTv(): Promise<TmdbItem[]> {
  const data = await cachedFetchJson<{ results?: TmdbItem[] }>(
    `${TMDB_BASE_URL}/trending/tv/day?${TMDB_KEY_PARAM}language=en-US`
  );
  if (!data?.results) return [];
  return data.results.map((t: TmdbItem) => ({
    ...t,
    media_type: "tv",
  }));
}

/** Fetch trending mixed media of the day from TMDB */
export async function fetchTrendingAll(): Promise<TmdbItem[]> {
  const data = await cachedFetchJson<{ results?: TmdbItem[] }>(
    `${TMDB_BASE_URL}/trending/all/day?${TMDB_KEY_PARAM}language=en-US`
  );
  return data?.results || [];
}

/** Fetch popular Anime series (TV with animation genre in Japanese) */
export async function fetchTrendingAnime(): Promise<TmdbItem[]> {
  const data = await cachedFetchJson<{ results?: TmdbItem[] }>(
    `${TMDB_BASE_URL}/discover/tv?${TMDB_KEY_PARAM}with_genres=16&with_original_language=ja&sort_by=popularity.desc&language=en-US`
  );
  if (!data?.results) return [];
  return data.results.map((a: TmdbItem) => ({
    ...a,
    media_type: "tv",
  }));
}

/**
 * Where a Blind Verdikt draw comes from: "india" = made in India (best rated first), "india-popular" = streaming in
 * India (most popular first), "global" = best rated anywhere.
 */
export type DrawPool = "india" | "india-popular" | "global";

/**
 * One page of well-rated titles from `pool`, plus how many pages it has (Blind Verdikt draws from a random page).
 * Series is live-action only and Anime is Japanese animation only, so the two never overlap. The vote floors keep
 * obscure titles with a few perfect votes out; Indian titles get far fewer TMDB votes, so their floors are lower.
 */
export async function fetchTopRatedPage(
  type: "MOVIE" | "SERIES" | "ANIME",
  page: number,
  pool: DrawPool = "global"
): Promise<{ results: TmdbItem[]; totalPages: number }> {
  const filter = {
    MOVIE: `movie?vote_count.gte=${pool === "india" ? 150 : 3000}`,
    // Live-action only: 16 = Animation genre, 210024 = "anime" keyword
    SERIES: `tv?vote_count.gte=${pool === "india" ? 40 : 800}&without_genres=16&without_keywords=210024`,
    ANIME: "tv?vote_count.gte=300&with_genres=16&with_original_language=ja",
  }[type];
  const region = {
    india: "&with_origin_country=IN&sort_by=vote_average.desc",
    "india-popular": "&watch_region=IN&with_watch_monetization_types=flatrate|free|ads&sort_by=popularity.desc",
    global: "&sort_by=vote_average.desc",
  }[pool];
  const data = await cachedFetchJson<{ results?: TmdbItem[]; total_pages?: number }>(
    `${TMDB_BASE_URL}/discover/${filter}${region}&vote_average.gte=7&page=${page}` +
      `&${TMDB_KEY_PARAM}language=en-US`
  );
  return { results: data?.results || [], totalPages: data?.total_pages || 0 };
}

/**
 * Fetch detailed movie information from TMDB, including belongs_to_collection.
 */
/** Cached like the shelves: a franchise row asks for every film in it, so repeat visits shouldn't refetch them all */
export async function fetchTmdbMovieDetails(tmdbId: string | number): Promise<TmdbItem | null> {
  return cachedFetchJson<TmdbItem>(`${TMDB_BASE_URL}/movie/${tmdbId}?${TMDB_KEY_PARAM}language=en-US`);
}

export interface TmdbCrewCredit {
  name: string;
  job: string;
}

export interface TmdbCastCredit {
  id: number;
  name: string;
  character: string;
  profileUrl: string | null;
}

export interface TmdbHeroDetails {
  tagline: string | null;
  /** TMDB audience score (0-10), the fallback for the consensus verdict when no member has reviewed */
  voteAverage: number | null;
  voteCount: number | null;
  /** Billed order, up to 12 */
  cast: TmdbCastCredit[];
  ageRating: string | null;
  releaseDate: string | null;
  runtimeMinutes: number | null;
  genres: string[];
  crew: TmdbCrewCredit[];
  backdrops: string[];
  /** Official title-treatment logo (transparent PNG/SVG), English or language-free; null when TMDB has none */
  logo: string | null;
  /** YouTube trailers, teasers and clips, trailers first */
  videos: TmdbVideo[];
  belongs_to_collection: TmdbItem["belongs_to_collection"];
}

export interface TmdbVideo {
  /** YouTube video id */
  key: string;
  name: string;
  type: string;
}

const VIDEO_ORDER = ["Trailer", "Teaser", "Clip", "Featurette", "Behind the Scenes"];

const CREW_JOBS = ["Director", "Screenplay", "Writer", "Story"];

/**
 * Movie or TV details with credits, age ratings and backdrops in one request.
 * Age rating prefers India, then US. Returns null on failure.
 */
export async function fetchTmdbHeroDetails(
  type: MediaType,
  tmdbId: string | number
): Promise<TmdbHeroDetails | null> {
  const isTv = type === "SERIES" || type === "ANIME";
  try {
    // Text-free (null) backdrops first so the slideshow has no burned-in titles
    const res = await fetchWithTimeout(
      `${TMDB_BASE_URL}/${isTv ? "tv" : "movie"}/${tmdbId}?${TMDB_KEY_PARAM}language=en-US` +
        `&append_to_response=credits,release_dates,content_ratings,images,videos&include_image_language=null,en`,
      {},
      6000
    );
    if (!res.ok) return null;
    const d = await res.json();

    let ageRating: string | null = null;
    for (const region of ["IN", "US"]) {
      if (isTv) {
        ageRating = d.content_ratings?.results?.find((r: { iso_3166_1: string }) => r.iso_3166_1 === region)?.rating || null;
      } else {
        const dates: { certification: string }[] =
          d.release_dates?.results?.find((r: { iso_3166_1: string }) => r.iso_3166_1 === region)?.release_dates || [];
        ageRating = dates.find((x) => x.certification)?.certification || null;
      }
      if (ageRating) break;
    }

    // One entry per person, jobs merged ("Director, Writer"), in CREW_JOBS order
    const byName = new Map<string, string[]>();
    for (const job of CREW_JOBS) {
      for (const c of (d.credits?.crew || []) as TmdbCrewCredit[]) {
        if (c.job !== job) continue;
        const jobs = byName.get(c.name) || [];
        if (!jobs.includes(job)) byName.set(c.name, [...jobs, job]);
      }
    }
    const crew = [...byName].slice(0, 6).map(([name, jobs]) => ({ name, job: jobs.join(", ") }));

    const backdrops = ((d.images?.backdrops || []) as { file_path: string; iso_639_1: string | null }[])
      .sort((a, b) => Number(a.iso_639_1 !== null) - Number(b.iso_639_1 !== null))
      .slice(0, 3)
      .map((b) => `${TMDB_IMG}/t/p/w1280${b.file_path}`);

    const logoPath = ((d.images?.logos || []) as { file_path: string; iso_639_1: string | null }[])
      .sort((a, b) => Number(a.iso_639_1 !== "en") - Number(b.iso_639_1 !== "en"))[0]?.file_path;

    const videos = ((d.videos?.results || []) as { key: string; name: string; type: string; site: string; official?: boolean }[])
      .filter((v) => v.site === "YouTube" && VIDEO_ORDER.includes(v.type))
      .sort(
        (a, b) =>
          VIDEO_ORDER.indexOf(a.type) - VIDEO_ORDER.indexOf(b.type) || Number(b.official ?? false) - Number(a.official ?? false)
      )
      .slice(0, 8)
      .map(({ key, name, type }) => ({ key, name, type }));

    const cast = ((d.credits?.cast || []) as { id: number; name: string; character?: string; profile_path: string | null }[])
      .slice(0, 12)
      .map((c) => ({
        id: c.id,
        name: c.name,
        character: c.character || "",
        profileUrl: c.profile_path ? `${TMDB_IMG}/t/p/w185${c.profile_path}` : null,
      }));

    return {
      tagline: d.tagline || null,
      voteAverage: d.vote_count ? d.vote_average : null,
      voteCount: d.vote_count ?? null,
      cast,
      ageRating,
      releaseDate: (isTv ? d.first_air_date : d.release_date) || null,
      runtimeMinutes: (isTv ? d.episode_run_time?.[0] : d.runtime) || null,
      genres: ((d.genres || []) as { name: string }[]).map((g) => g.name),
      crew,
      backdrops,
      logo: logoPath ? `${TMDB_IMG}/t/p/w500${logoPath}` : null,
      videos,
      belongs_to_collection: d.belongs_to_collection ?? null,
    };
  } catch (err) {
    console.error(`Failed to fetch hero details for ${tmdbId}`, err);
    return null;
  }
}

/**
 * Fetch complete franchise/collection details with all timeline parts.
 */
export async function fetchTmdbCollection(collectionId: string | number): Promise<TmdbCollection | null> {
  try {
    const res = await fetchWithTimeout(
      `${TMDB_BASE_URL}/collection/${collectionId}?${TMDB_KEY_PARAM}language=en-US`,
      {},
      5000
    );
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.error(`Failed to fetch collection ${collectionId}`, err);
    return null;
  }
}

/**
 * Fetch recommendations for a movie or TV show.
 */
export async function fetchTmdbRecommendations(
  type: MediaType,
  tmdbId: string | number
): Promise<TmdbItem[]> {
  try {
    const endpoint = type === "SERIES" || type === "ANIME" ? "tv" : "movie";
    const res = await fetchWithTimeout(
      `${TMDB_BASE_URL}/${endpoint}/${tmdbId}/recommendations?${TMDB_KEY_PARAM}language=en-US`,
      {},
      5000
    );
    if (!res.ok) return [];
    const data = await res.json();
    return (data.results || []).map((item: TmdbItem) => ({
      ...item,
      media_type: type === "SERIES" || type === "ANIME" ? "tv" : "movie",
    }));
  } catch (err) {
    console.error(`Failed to fetch recommendations for ${tmdbId}`, err);
    return [];
  }
}

/**
 * YouTube trailer for a movie or TV show: official trailer first, then any trailer, then a teaser.
 * Returns null when TMDB lists none or the request fails.
 */
export async function fetchTmdbTrailerUrl(type: MediaType, tmdbId: string | number): Promise<string | null> {
  try {
    const endpoint = type === "SERIES" || type === "ANIME" ? "tv" : "movie";
    const res = await fetchWithTimeout(
      // Anime and Indian titles often only have Japanese or Indian-language trailers; English ones still win below
      `${TMDB_BASE_URL}/${endpoint}/${tmdbId}/videos?${TMDB_KEY_PARAM}language=en-US` +
        `&include_video_language=en,hi,ja,ta,te,ml,kn,null`,
      {},
      4000
    );
    if (!res.ok) return null;
    const data = await res.json();
    const videos: { site: string; type: string; official: boolean; key: string; iso_639_1: string }[] = (
      data.results || []
    )
      .filter((v: { site: string }) => v.site === "YouTube")
      .sort((a: { iso_639_1: string }, b: { iso_639_1: string }) => Number(b.iso_639_1 === "en") - Number(a.iso_639_1 === "en"));
    const pick =
      videos.find((v) => v.type === "Trailer" && v.official) ||
      videos.find((v) => v.type === "Trailer") ||
      videos.find((v) => v.type === "Teaser");
    return pick ? `https://www.youtube.com/watch?v=${pick.key}` : null;
  } catch (err) {
    console.error(`Failed to fetch trailer for ${tmdbId}`, err);
    return null;
  }
}

export type WatchOffer ="flatrate" | "free" | "ads" | "rent" | "buy";

export interface TmdbWatchProvider {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
  offer: WatchOffer;
}

/**
 * India (IN) watch providers for a movie or TV show, one entry per provider,
 * streaming offers (flatrate, free, ads) before rent/buy. Returns null on failure.
 */
export async function fetchTmdbWatchProvidersIN(
  type: MediaType,
  tmdbId: string | number
): Promise<TmdbWatchProvider[] | null> {
  try {
    const endpoint = type === "SERIES" || type === "ANIME" ? "tv" : "movie";
    const res = await fetchWithTimeout(
      `${TMDB_BASE_URL}/${endpoint}/${tmdbId}/watch/providers?${TMDB_KEY_PARAM}`,
      {},
      5000
    );
    if (!res.ok) return null;
    const data = await res.json();
    const inProviders = data.results?.IN;
    if (!inProviders) return [];
    const seen = new Set<number>();
    const out: TmdbWatchProvider[] = [];
    for (const offer of ["flatrate", "free", "ads", "rent", "buy"] as WatchOffer[]) {
      for (const p of inProviders[offer] || []) {
        if (seen.has(p.provider_id)) continue;
        seen.add(p.provider_id);
        out.push({ provider_id: p.provider_id, provider_name: p.provider_name, logo_path: p.logo_path, offer });
      }
    }
    return out;
  } catch (err) {
    console.error(`Failed to fetch watch providers for ${tmdbId}`, err);
    return null;
  }
}

// ── Discovery helpers (homepage shelves) ─────────────────────────────────────

type TmdbParams = Record<string, string | number | boolean>;

/** GET a TMDB v3 list endpoint; returns `results` (tagged with media_type) or [] on any failure. */
async function tmdbList(path: string, params: TmdbParams, mediaType?: "movie" | "tv"): Promise<TmdbItem[]> {
  try {
    const query = new URLSearchParams(`${TMDB_KEY_PARAM}language=en-US`);
    for (const [key, value] of Object.entries(params)) query.set(key, String(value));
    const url = `${TMDB_BASE_URL}${path}?${query}`;
    const data = await cachedFetchJson<{ results?: TmdbItem[] }>(url);
    if (!data?.results) return [];
    const results: TmdbItem[] = data.results;
    return mediaType ? results.map((r) => ({ ...r, media_type: mediaType })) : results;
  } catch (err) {
    console.error(`TMDB request failed: ${path}`, err);
    return [];
  }
}

/**
 * The most hyped movies releasing worldwide in the next 45 days (theatrical, limited or digital), most popular first.
 * TMDB popularity is its hype signal for unreleased titles: it tracks views, watchlists and searches.
 */
export async function fetchHypedUpcomingMovies(limit = 3): Promise<TmdbItem[]> {
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const results = await tmdbList(
    "/discover/movie",
    {
      "primary_release_date.gte": day(1),
      "primary_release_date.lte": day(45),
      with_release_type: "2|3|4",
      sort_by: "popularity.desc",
      include_adult: false,
    },
    "movie"
  );
  return results.filter((m) => m.poster_path).slice(0, limit);
}

/** Trending movies + TV of the week. */
export function fetchTrendingAllWeek(): Promise<TmdbItem[]> {
  return tmdbList("/trending/all/week", {}).then((items) =>
    items.filter((i) => i.media_type === "movie" || i.media_type === "tv")
  );
}

/** Popular Indian movies or series (Hindi, Tamil, Telugu, Malayalam, Kannada) available in India. */
export function fetchIndianTitles(kind: "movie" | "tv"): Promise<TmdbItem[]> {
  return tmdbList(
    `/discover/${kind}`,
    {
      watch_region: "IN",
      with_origin_country: "IN",
      with_original_language: "hi|ta|te|ml|kn",
      sort_by: "popularity.desc",
      include_adult: false,
    },
    kind
  );
}

// ── Entertainment schedule ───────────────────────────────────────────────────

export type { ScheduleTimeline };
export type ScheduleMediaFilter = "ALL" | "MOVIE" | "SERIES" | "ANIME" | "BOOK";

export interface ScheduleEntry {
  id: string;
  type: MediaType;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  poster: string;
  popularity: number;
}

/** Indian + global movies, series and anime releasing in the timeline's window, from TMDB discover. */
export async function fetchEntertainmentSchedule({
  timeline,
  mediaType,
}: {
  timeline: ScheduleTimeline;
  mediaType: Exclude<ScheduleMediaFilter, "BOOK">;
}): Promise<ScheduleEntry[]> {
  const [from, to] = scheduleWindow(timeline);
  const movieDates: TmdbParams = { "primary_release_date.gte": from, ...(to && { "primary_release_date.lte": to }) };
  const tvDates: TmdbParams = { "first_air_date.gte": from, ...(to && { "first_air_date.lte": to }) };
  // No `region`: TMDB would then filter on India dates while we group by the global date shown
  const base: TmdbParams = { sort_by: "popularity.desc", include_adult: false };
  const india: TmdbParams = { with_origin_country: "IN" };
  const anime: TmdbParams = { with_genres: 16, with_origin_country: "JP" };

  const wantsMovie = mediaType === "ALL" || mediaType === "MOVIE";
  const wantsTv = mediaType === "ALL" || mediaType === "SERIES";
  const wantsAnime = mediaType === "ALL" || mediaType === "ANIME";

  const jobs: Promise<ScheduleEntry[]>[] = [];
  const run = (path: string, params: TmdbParams, kind: "movie" | "tv", type: MediaType) =>
    jobs.push(
      tmdbList(path, params, kind).then((items) =>
        items.flatMap((i) => {
          const date = i.release_date || i.first_air_date;
          return i.poster_path && date && bucketForDate(date) === timeline
            ? [{
                id: String(i.id),
                type,
                title: (i.title || i.name || "Untitled").trim(),
                date,
                poster: `${TMDB_IMG}/t/p/w500${i.poster_path}`,
                popularity: i.popularity ?? 0,
              }]
            : [];
        })
      )
    );

  if (wantsMovie) {
    run("/discover/movie", { ...base, ...movieDates, ...india }, "movie", "MOVIE");
    run("/discover/movie", { ...base, ...movieDates }, "movie", "MOVIE");
  }
  if (wantsTv) {
    run("/discover/tv", { ...base, ...tvDates, ...india }, "tv", "SERIES");
    run("/discover/tv", { ...base, ...tvDates, without_genres: 16 }, "tv", "SERIES");
  }
  if (wantsAnime) {
    run("/discover/tv", { ...base, ...tvDates, ...anime }, "tv", "ANIME");
    if (mediaType === "ANIME") run("/discover/movie", { ...base, ...movieDates, ...anime }, "movie", "ANIME");
  }

  const seen = new Set<string>();
  const entries = (await Promise.all(jobs))
    .flat()
    .filter((e) => {
      const key = `${e.type === "MOVIE" ? "m" : "t"}${e.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  return entries.sort((a, b) => a.date.localeCompare(b.date));
}
