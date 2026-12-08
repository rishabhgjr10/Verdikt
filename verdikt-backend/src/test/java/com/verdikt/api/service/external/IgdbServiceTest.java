package com.verdikt.api.service.external;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

class IgdbServiceTest {
    private static final String GAMES = """
            [
              {"id":1,"name":"Elden Ring Guide","total_rating":99,"total_rating_count":20},
              {"id":2,"name":"Elden Ring","total_rating":80,"total_rating_count":150},
              {"id":119133,"name":"Elden Ring","total_rating":91,"total_rating_count":1000,
              "first_release_date":1645747200,"cover":{"image_id":"cover123"},
              "screenshots":[{"image_id":"screenshot123"}],"storyline":"The Lands Between.",
              "platforms":[{"name":"PC (Microsoft Windows)"},{"name":"PlayStation 5","abbreviation":"PS5"}],
              "involved_companies":[{"developer":true,"company":{"name":"FromSoftware"}},
                                    {"publisher":true,"company":{"name":"Bandai Namco"}}]}
            ]
            """;

    private HttpServer server;

    @AfterEach
    void stopServer() {
        if (server != null) server.stop(0);
    }

    @Test
    void ranksNormalizedTitlesAndKeepsProviderRatingsSeparateFromConsensus() throws IOException {
        var queries = new ArrayList<String>();
        var tokens = new AtomicInteger();
        var service = serviceAnswering(HttpStatus.OK, queries, tokens);

        var search = service.searchGames("elden-ring");
        assertThat(search).extracting("externalId").containsExactly("119133", "2", "1");
        var flagship = search.get(0);
        assertThat(flagship.getVoteAverage()).isEqualTo(9.1);
        assertThat(flagship.getConsensus()).isNull();
        assertThat(flagship.getReleaseDate()).isEqualTo(LocalDate.of(2022, 2, 25));
        assertThat(flagship.getCoverImage()).endsWith("/t_cover_big/cover123.jpg");
        assertThat(flagship.getBackdropImage()).endsWith("/t_screenshot_huge/screenshot123.jpg");
        assertThat(flagship.getCreatorsJson()).containsExactly("FromSoftware");
        assertThat(flagship.getPublishersJson()).containsExactly("Bandai Namco");
        assertThat(flagship.getPlatformsJson()).containsExactly("PC", "PS5");
        assertThat(flagship.getDescription()).isEqualTo("The Lands Between.");

        service.searchGames("");
        service.searchGames("");
        service.blindGames(1);
        assertThat(tokens.get()).isEqualTo(1);
        assertThat(queries).hasSize(3);
        assertThat(queries.get(0)).contains("search \"Elden Ring\"");
        assertThat(queries.get(1)).contains("cover != null", "game_type = (0,8,9)", "total_rating_count > 50");
        assertThat(queries.get(2)).contains("total_rating >= 80", "total_rating_count >= 100");
    }

    @Test
    void usesSameFallbackIdsForBrowseSearchDetailsAndBlindDuringRateLimits() throws IOException {
        var queries = new ArrayList<String>();
        var service = serviceAnswering(HttpStatus.TOO_MANY_REQUESTS, queries, new AtomicInteger());

        assertThat(service.searchGames("")).hasSizeBetween(12, 15);
        assertThat(service.searchGames("G.T.A. V")).extracting("externalId").containsExactly("1020");
        assertThat(service.fetchGameDetails("1020").getCoverImage()).endsWith("/library_600x900.jpg");
        assertThat(service.blindGames(1)).hasSizeBetween(12, 15).allSatisfy(game -> {
            assertThat(game.getVoteAverage()).isGreaterThanOrEqualTo(8.0);
            assertThat(game.getVoteCount()).isGreaterThanOrEqualTo(100);
        });
        assertThat(queries).hasSize(1);
    }

    private IgdbService serviceAnswering(HttpStatus status, List<String> queries, AtomicInteger tokens) throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v4/games", exchange -> {
            queries.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] response = (status.is2xxSuccessful() ? GAMES : "{}").getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set(HttpHeaders.CONTENT_TYPE, "application/json");
            exchange.sendResponseHeaders(status.value(), response.length);
            try (var out = exchange.getResponseBody()) {
                out.write(response);
            }
        });
        server.start();

        WebClient client = WebClient.builder().filter((request, next) -> {
            if (request.url().equals(URI.create("https://id.twitch.tv/oauth2/token"))) {
                tokens.incrementAndGet();
                return Mono.just(ClientResponse.create(HttpStatus.OK)
                        .header(HttpHeaders.CONTENT_TYPE, "application/json")
                        .body("""
                                {"access_token":"test-token","expires_in":3600}
                                """)
                        .build());
            }
            assertThat(request.headers().getFirst(HttpHeaders.AUTHORIZATION)).isEqualTo("Bearer test-token");
            return next.exchange(request);
        }).build();
        var service = new IgdbService(client);
        ReflectionTestUtils.setField(service, "clientId", "test-client");
        ReflectionTestUtils.setField(service, "clientSecret", "test-secret");
        ReflectionTestUtils.setField(service, "baseUrl", "http://127.0.0.1:" + server.getAddress().getPort() + "/v4");
        return service;
    }
}
