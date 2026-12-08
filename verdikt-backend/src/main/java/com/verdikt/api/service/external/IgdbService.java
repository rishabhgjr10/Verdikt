package com.verdikt.api.service.external;

import com.fasterxml.jackson.databind.JsonNode;
import com.verdikt.api.MediaType;
import com.verdikt.api.dto.MediaItemDTO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.BodyInserters;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;

import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.stream.StreamSupport;

@Service
public class IgdbService {

    private static final Logger log = LoggerFactory.getLogger(IgdbService.class);
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(4);
    private static final Duration FEED_TTL = Duration.ofMinutes(5);
    private static final int PAGE_SIZE = 20;
    private static final int SEARCH_LIMIT = 400;
    private static final int BLIND_PAGE_SIZE = 50;
    private static final String FIELDS = "fields id,name,first_release_date,summary,storyline,cover.image_id,"
            + "screenshots.image_id,videos.video_id,genres.name,platforms.name,platforms.abbreviation,"
            + "involved_companies.company.name,involved_companies.developer,involved_companies.publisher,"
            + "total_rating,total_rating_count; ";
    private static final String GAME_TYPES = "cover != null & game_type = (0,8,9) & version_parent = null";
    private static final Comparator<MediaItemDTO> AUDIENCE_ORDER = Comparator
            .comparing(MediaItemDTO::getVoteCount, Comparator.nullsLast(Comparator.reverseOrder()))
            .thenComparing(MediaItemDTO::getVoteAverage, Comparator.nullsLast(Comparator.reverseOrder()));

    private final WebClient webClient;
    private final Map<String, FeedPage> feeds = new ConcurrentHashMap<>();

    @Value("${verdikt.integrations.igdb.client-id:}")
    private String clientId;

    @Value("${verdikt.integrations.igdb.client-secret:}")
    private String clientSecret;

    @Value("${verdikt.integrations.igdb.base-url:https://api.igdb.com/v4}")
    private String baseUrl;

    private String cachedBearerToken;
    private Instant tokenExpiration = Instant.MIN;
    private volatile Instant retryAfter = Instant.MIN;

    private record FeedPage(JsonNode rows, Instant expiresAt) {}

    public IgdbService(WebClient webClient) {
        this.webClient = webClient;
    }

    private synchronized String getBearerToken() {
        if (clientId == null || clientId.isBlank() || clientSecret == null || clientSecret.isBlank()
                || Instant.now().isBefore(retryAfter)) {
            return null;
        }
        if (cachedBearerToken != null && Instant.now().isBefore(tokenExpiration)) {
            return cachedBearerToken;
        }

        try {
            JsonNode response = webClient.post()
                    .uri("https://id.twitch.tv/oauth2/token")
                    .body(BodyInserters.fromFormData("client_id", clientId)
                            .with("client_secret", clientSecret)
                            .with("grant_type", "client_credentials"))
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block(REQUEST_TIMEOUT);

            String token = response == null ? "" : response.path("access_token").asText();
            if (!token.isBlank()) {
                cachedBearerToken = token;
                long expiresIn = response.path("expires_in").asLong(3600);
                tokenExpiration = Instant.now().plusSeconds(Math.max(0, expiresIn - 60));
                return cachedBearerToken;
            }
        } catch (RuntimeException e) {
            log.warn("Twitch OAuth for IGDB failed ({})", e.getClass().getSimpleName());
        }
        retryAfter = Instant.now().plusSeconds(30);
        return null;
    }

    public List<MediaItemDTO> searchGames(String query) {
        return searchGames(query, 1);
    }

    public List<MediaItemDTO> searchGames(String query, int page) {
        int targetPage = Math.max(1, Math.min(page, 20));
        if (query == null || query.isBlank()) {
            return feed(false, targetPage);
        }

        String titleQuery = gameQuery(query);
        String searchTerm = CuratedGames.canonicalTitle(titleQuery).replaceAll("[^\\p{L}\\p{N}]+", " ").strip();
        if (searchTerm.isEmpty()) {
            return List.of();
        }
        JsonNode rows = requestGames("search \"" + searchTerm + "\"; where " + GAME_TYPES + "; limit " + SEARCH_LIMIT + ";");
        List<MediaItemDTO> candidates = rows == null ? CuratedGames.items().stream()
                .filter(item -> normalizeTitle(item.getTitle()).contains(normalizeTitle(titleQuery)))
                .toList() : mapGames(rows);
        return candidates.stream().sorted(searchOrder(query))
                .skip((long) (targetPage - 1) * PAGE_SIZE).limit(PAGE_SIZE).toList();
    }

    public static Comparator<MediaItemDTO> searchOrder(String query) {
        String title = normalizeTitle(gameQuery(query));
        return Comparator.comparing((MediaItemDTO item) -> !normalizeTitle(item.getTitle()).equals(title))
                .thenComparing(AUDIENCE_ORDER);
    }

    private static String gameQuery(String query) {
        return switch (normalizeTitle(query)) {
            case "gtav", "gta5", "grandtheftauto5" -> "Grand Theft Auto V";
            case "rdr2", "reddeadredemptionii" -> "Red Dead Redemption 2";
            default -> query;
        };
    }

    static String normalizeTitle(String title) {
        return Normalizer.normalize(title, Normalizer.Form.NFKD).toLowerCase(Locale.ROOT)
                .replaceAll("[^\\p{L}\\p{N}]", "");
    }

    public List<MediaItemDTO> blindGames(int page) {
        return feed(true, Math.max(1, Math.min(page, 5)));
    }

    private List<MediaItemDTO> feed(boolean blind, int page) {
        int limit = blind ? BLIND_PAGE_SIZE : PAGE_SIZE;
        String ratings = blind ? "total_rating >= 80 & total_rating_count >= 100" : "total_rating_count > 50";
        String query = "where " + GAME_TYPES + " & " + ratings
                + "; sort total_rating desc; limit " + limit + "; offset " + (page - 1) * limit + ";";

        FeedPage cached = feeds.get(query);
        if (cached != null && Instant.now().isBefore(cached.expiresAt())) {
            return mapGames(cached.rows());
        }
        JsonNode rows = requestGames(query);
        if (rows != null && !rows.isEmpty()) {
            feeds.put(query, new FeedPage(rows, Instant.now().plus(FEED_TTL)));
            return mapGames(rows);
        }
        if (rows == null && cached != null) {
            return mapGames(cached.rows());
        }
        return page == 1 ? CuratedGames.items() : List.of();
    }

    public MediaItemDTO fetchGameDetails(String externalId) {
        if (externalId == null || !externalId.matches("[1-9][0-9]{0,9}")) {
            return null;
        }
        JsonNode rows = requestGames("where id = " + externalId + "; limit 1;");
        if (rows != null && !rows.isEmpty()) {
            return mapGame(rows.get(0));
        }
        return CuratedGames.items().stream().filter(item -> externalId.equals(item.getExternalId()))
                .findFirst().orElse(null);
    }

    private JsonNode requestGames(String query) {
        String token = getBearerToken();
        if (token == null) {
            return null;
        }

        try {
            JsonNode rows = webClient.post()
                    .uri(baseUrl + "/games")
                    .header("Client-ID", clientId)
                    .headers(headers -> headers.setBearerAuth(token))
                    .contentType(org.springframework.http.MediaType.TEXT_PLAIN)
                    .bodyValue(FIELDS + query)
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block(REQUEST_TIMEOUT);
            return rows != null && rows.isArray() ? rows : null;
        } catch (WebClientResponseException e) {
            int status = e.getStatusCode().value();
            if (status == 429) {
                retryAfter = Instant.now().plusSeconds(30);
            } else if (status == 401) {
                synchronized (this) {
                    if (token.equals(cachedBearerToken)) {
                        tokenExpiration = Instant.MIN;
                    }
                }
            }
            log.warn("IGDB games request returned HTTP {}", status);
        } catch (RuntimeException e) {
            log.warn("IGDB games request failed ({})", e.getClass().getSimpleName());
        }
        return null;
    }

    private List<MediaItemDTO> mapGames(JsonNode rows) {
        return StreamSupport.stream(rows.spliterator(), false)
                .filter(row -> row.hasNonNull("id") && row.hasNonNull("name"))
                .map(this::mapGame).toList();
    }

    private MediaItemDTO mapGame(JsonNode node) {
        LocalDate release = node.hasNonNull("first_release_date")
                ? Instant.ofEpochSecond(node.path("first_release_date").asLong()).atOffset(ZoneOffset.UTC).toLocalDate()
                : null;
        String trailer = node.path("videos").path(0).path("video_id").asText("");
        String summary = node.path("summary").asText("");
        JsonNode companies = node.path("involved_companies");

        var item = MediaItemDTO.builder()
                .externalId(node.path("id").asText())
                .mediaType(MediaType.GAME)
                .title(node.path("name").asText())
                .releaseYear(release == null ? null : release.getYear())
                .releaseDate(release)
                .coverImage(imageUrl(node.path("cover"), "t_cover_big"))
                .backdropImage(imageUrl(node.path("screenshots").path(0), "t_screenshot_huge"))
                .description(summary.isBlank() ? node.path("storyline").asText(null) : summary)
                .trailerUrl(trailer.matches("[A-Za-z0-9_-]{11}") ? "https://www.youtube.com/watch?v=" + trailer : null)
                .creatorsJson(names(companies, company -> company.path("developer").asBoolean()
                        ? company.path("company").path("name").asText() : null))
                .genresJson(names(node.path("genres"), genre -> genre.path("name").asText()))
                .platformsJson(names(node.path("platforms"), IgdbService::platformName))
                .build();
        item.setPublishersJson(names(companies, company -> company.path("publisher").asBoolean()
                ? company.path("company").path("name").asText() : null));
        if (node.hasNonNull("total_rating")) {
            item.setVoteAverage(node.path("total_rating").asDouble() / 10);
        }
        if (node.hasNonNull("total_rating_count")) {
            item.setVoteCount(node.path("total_rating_count").asInt());
        }
        return item;
    }

    private static List<String> names(JsonNode nodes, Function<JsonNode, String> mapper) {
        return StreamSupport.stream(nodes.spliterator(), false).map(mapper)
                .filter(Objects::nonNull).filter(name -> !name.isBlank()).distinct().toList();
    }

    private static String platformName(JsonNode platform) {
        String name = platform.path("name").asText();
        return switch (name) {
            case "PC (Microsoft Windows)" -> "PC";
            case "Nintendo Switch" -> "Switch";
            case "Xbox One", "Xbox 360" -> name;
            case "Nintendo Switch 2" -> "Switch 2";
            case "Xbox Series X|S", "Xbox Series X/S" -> "Xbox Series X|S";
            default -> platform.path("abbreviation").asText(name);
        };
    }

    private static String imageUrl(JsonNode image, String size) {
        String id = image.path("image_id").asText();
        return id.isBlank() ? null : "https://images.igdb.com/igdb/image/upload/" + size + "/" + id + ".jpg";
    }
}
