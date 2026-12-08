package com.verdikt.api;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(
        name = "media_items",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_media_external_type",
                columnNames = {"external_id", "media_type"}
        )
)
public class MediaItem {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "id", nullable = false, updatable = false, columnDefinition = "VARCHAR(36)")
    private UUID id;

    @Column(name = "external_id", nullable = false, length = 255)
    private String externalId;

    @Enumerated(EnumType.STRING)
    @Column(name = "media_type", nullable = false, length = 20)
    private MediaType mediaType;

    @Column(nullable = false, length = 512)
    private String title;

    @Column(name = "release_year")
    private Integer releaseYear;

    @Column(name = "cover_image", length = 512)
    private String coverImage;

    @Column(name = "backdrop_image", length = 512)
    private String backdropImage;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "trailer_url", length = 512)
    private String trailerUrl;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "creators_json", columnDefinition = "json")
    private List<String> creatorsJson;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "genres_json", columnDefinition = "json")
    private List<String> genresJson;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "platforms_json", columnDefinition = "json")
    private List<String> platformsJson;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "publishers_json", columnDefinition = "json")
    private List<String> publishersJson;

    public List<String> getPublishersJson() {
        return publishersJson;
    }

    public void setPublishersJson(List<String> publishersJson) {
        this.publishersJson = publishersJson;
    }

    @Column(name = "release_date")
    private LocalDate releaseDate;

    @Column(name = "imdb_id", length = 20)
    private String imdbId;

    /** Cached external rating sources (see RatingsService); never contains provider keys. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "ratings_json", columnDefinition = "json")
    private List<Map<String, Object>> ratingsJson;

    @Column(name = "ratings_fetched_at")
    private Instant ratingsFetchedAt;

    /** Vote average and count from the provider (never from client-sent details); null until known */
    @Column(name = "vote_average")
    private Double voteAverage;

    @Column(name = "vote_count")
    private Integer voteCount;

    public MediaItem() {
    }

    public Double getVoteAverage() {
        return voteAverage;
    }

    public void setVoteAverage(Double voteAverage) {
        this.voteAverage = voteAverage;
    }

    public Integer getVoteCount() {
        return voteCount;
    }

    public void setVoteCount(Integer voteCount) {
        this.voteCount = voteCount;
    }

    public MediaItem(UUID id, String externalId, MediaType mediaType, String title, Integer releaseYear,
                     String coverImage, String backdropImage, String description, String trailerUrl,
                     List<String> creatorsJson, List<String> genresJson, List<String> platformsJson) {
        this.id = id;
        this.externalId = externalId;
        this.mediaType = mediaType;
        this.title = title;
        this.releaseYear = releaseYear;
        this.coverImage = coverImage;
        this.backdropImage = backdropImage;
        this.description = description;
        this.trailerUrl = trailerUrl;
        this.creatorsJson = creatorsJson;
        this.genresJson = genresJson;
        this.platformsJson = platformsJson;
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public String getExternalId() {
        return externalId;
    }

    public void setExternalId(String externalId) {
        this.externalId = externalId;
    }

    public MediaType getMediaType() {
        return mediaType;
    }

    public void setMediaType(MediaType mediaType) {
        this.mediaType = mediaType;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public Integer getReleaseYear() {
        return releaseYear;
    }

    public void setReleaseYear(Integer releaseYear) {
        this.releaseYear = releaseYear;
    }

    public String getCoverImage() {
        return coverImage;
    }

    public void setCoverImage(String coverImage) {
        this.coverImage = coverImage;
    }

    public String getBackdropImage() {
        return backdropImage;
    }

    public void setBackdropImage(String backdropImage) {
        this.backdropImage = backdropImage;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getTrailerUrl() {
        return trailerUrl;
    }

    public void setTrailerUrl(String trailerUrl) {
        this.trailerUrl = trailerUrl;
    }

    public List<String> getCreatorsJson() {
        return creatorsJson;
    }

    public void setCreatorsJson(List<String> creatorsJson) {
        this.creatorsJson = creatorsJson;
    }

    public List<String> getGenresJson() {
        return genresJson;
    }

    public void setGenresJson(List<String> genresJson) {
        this.genresJson = genresJson;
    }

    public List<String> getPlatformsJson() {
        return platformsJson;
    }

    public void setPlatformsJson(List<String> platformsJson) {
        this.platformsJson = platformsJson;
    }

    public LocalDate getReleaseDate() {
        return releaseDate;
    }

    public void setReleaseDate(LocalDate releaseDate) {
        this.releaseDate = releaseDate;
    }

    public String getImdbId() {
        return imdbId;
    }

    public void setImdbId(String imdbId) {
        this.imdbId = imdbId;
    }

    public List<Map<String, Object>> getRatingsJson() {
        return ratingsJson;
    }

    public void setRatingsJson(List<Map<String, Object>> ratingsJson) {
        this.ratingsJson = ratingsJson;
    }

    public Instant getRatingsFetchedAt() {
        return ratingsFetchedAt;
    }

    public void setRatingsFetchedAt(Instant ratingsFetchedAt) {
        this.ratingsFetchedAt = ratingsFetchedAt;
    }

    public static Builder builder() {
        return new Builder();
    }

    public static class Builder {
        private UUID id;
        private String externalId;
        private MediaType mediaType;
        private String title;
        private Integer releaseYear;
        private String coverImage;
        private String backdropImage;
        private String description;
        private String trailerUrl;
        private List<String> creatorsJson;
        private List<String> genresJson;
        private List<String> platformsJson;
        private LocalDate releaseDate;

        public Builder id(UUID id) {
            this.id = id;
            return this;
        }

        public Builder externalId(String externalId) {
            this.externalId = externalId;
            return this;
        }

        public Builder mediaType(MediaType mediaType) {
            this.mediaType = mediaType;
            return this;
        }

        public Builder title(String title) {
            this.title = title;
            return this;
        }

        public Builder releaseYear(Integer releaseYear) {
            this.releaseYear = releaseYear;
            return this;
        }

        public Builder coverImage(String coverImage) {
            this.coverImage = coverImage;
            return this;
        }

        public Builder backdropImage(String backdropImage) {
            this.backdropImage = backdropImage;
            return this;
        }

        public Builder description(String description) {
            this.description = description;
            return this;
        }

        public Builder trailerUrl(String trailerUrl) {
            this.trailerUrl = trailerUrl;
            return this;
        }

        public Builder creatorsJson(List<String> creatorsJson) {
            this.creatorsJson = creatorsJson;
            return this;
        }

        public Builder genresJson(List<String> genresJson) {
            this.genresJson = genresJson;
            return this;
        }

        public Builder platformsJson(List<String> platformsJson) {
            this.platformsJson = platformsJson;
            return this;
        }

        public Builder releaseDate(LocalDate releaseDate) {
            this.releaseDate = releaseDate;
            return this;
        }

        public MediaItem build() {
            MediaItem item = new MediaItem(id, externalId, mediaType, title, releaseYear, coverImage, backdropImage, description, trailerUrl, creatorsJson, genresJson, platformsJson);
            item.setReleaseDate(releaseDate);
            return item;
        }
    }
}
