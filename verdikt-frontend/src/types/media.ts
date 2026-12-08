export type MediaType = "MOVIE" | "SERIES" | "ANIME" | "GAME" | "BOOK";

export type Verdict = "PERFECTION" | "GO_FOR_IT" | "TIMEPASS" | "SKIP_IT";

export interface MediaItem {
  id: string;
  externalId: string;
  mediaType: MediaType;
  title: string;
  releaseYear: number | null;
  coverImage: string | null;
  backdropImage: string | null;
  description: string | null;
  trailerUrl: string | null;
  creatorsJson: string[] | null;
  publishersJson?: string[] | null;
  genresJson: string[] | null;
  platformsJson: string[] | null;
  /** Audience score (0-10) and vote count from the title's external provider. */
  voteAverage?: number | null;
  voteCount?: number | null;
  releaseDate?: string | null;
  /** Members' verdict from the API (most common, ties to the more cautious); absent until someone reviews it */
  consensus?: Verdict | null;
  reviewCount?: number | null;
}

export interface Review {
  id: string;
  userId: string;
  mediaItemId: string;
  verdict: Verdict;
  content: string;
  containsSpoilers: boolean;
  createdAt: string;
}

export interface ReviewWithRelations extends Review {
  user?: UserSummary;
  mediaItem?: MediaItem;
  allowComments?: boolean;
  likeCount?: number;
  commentCount?: number;
  likedByMe?: boolean;
}

export interface ReviewComment {
  id: string;
  reviewId: string;
  user: UserSummary;
  text: string;
  createdAt: string;
}

export interface UserSummary {
  id: string;
  username: string;
  avatarUrl: string | null;
}

export interface CreateReviewRequest {
  mediaItemId: string;
  verdict: Verdict;
  content: string;
  containsSpoilers: boolean;
}

export interface User {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  createdAt?: string;
  firstName?: string | null;
  lastName?: string | null;
  bio?: string | null;
  instagramUrl?: string | null;
  xUrl?: string | null;
  youtubeUrl?: string | null;
  /** Set by the API for accounts allowed to test Blind Verdikt without its daily limits */
  blindVerdiktOwner?: boolean;
}

/** Full new values for Edit Profile; blank clears a field. avatarStyle/avatarSeed are optional. */
export interface UpdateProfilePayload {
  firstName: string;
  lastName: string;
  bio: string;
  instagramUrl: string;
  xUrl: string;
  youtubeUrl: string;
  avatarStyle?: string;
  avatarSeed?: string;
}

export interface AuthResponse {
  token: string;
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
}

export interface CreateReviewPayload {
  mediaItemId?: string;
  verdict: Verdict;
  content: string;
  containsSpoilers: boolean;
  /** Omit to keep the review's current setting (new reviews default to true). */
  allowComments?: boolean;
  mediaDetails?: MediaItem;
}

export interface MediaItemSearchParams {
  query?: string;
  mediaType?: MediaType | "ALL";
  page?: number;
  size?: number;
}

// ── User media state, collections, Most Interested, ratings ────────────────

export interface RatingSource {
  key: string;
  label: string;
  value: number;
  display: string;
  count: number | null;
  url: string | null;
}

export interface MediaItemExtras {
  releaseDate?: string | null;
  topRatings?: RatingSource[] | null;
}

export interface MediaUserState {
  watched: boolean;
  watchLater: boolean;
  collectionIds: string[];
  hasReview: boolean;
  favorite: boolean;
}

export interface WatchedResult {
  watched: boolean;
  watchLater: boolean;
  deletedReview?: boolean;
}

export interface CollectionSummary {
  id: string;
  name: string;
  description: string | null;
  isPublic: boolean;
  isSystem: boolean;
  systemType: "WATCH_HISTORY" | null;
  itemCount: number;
  previewPosters: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CollectionDetail {
  collection: CollectionSummary;
  items: (MediaItem & MediaItemExtras)[];
}

export type InterestPeriod = "WEEK" | "MONTH" | "QUARTER" | "YEAR" | "ALL";

export interface MostInterestedItem {
  id: string | null;
  externalId: string;
  mediaType: MediaType;
  title: string;
  posterUrl: string | null;
  releaseDate: string | null;
  releaseYear: number | null;
  statusLabel: string | null;
  interestedCount: number | null;
}

export interface ExternalReview {
  author: string;
  rating: number | null;
  createdAt: string | null;
  excerpt: string;
  url: string;
}
