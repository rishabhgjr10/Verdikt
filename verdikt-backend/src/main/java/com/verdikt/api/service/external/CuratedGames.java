package com.verdikt.api.service.external;

import com.verdikt.api.MediaType;
import com.verdikt.api.dto.MediaItemDTO;

import java.time.LocalDate;
import java.util.List;

/** A fixed IGDB catalog snapshot for when live requests are unavailable. Art is from Steam's library catalog. */
final class CuratedGames {
    private static final List<Game> CATALOG = List.of(
            new Game(119171, 1086940, "Baldur's Gate III", "2023-08-03", 9.5, 1691,
                    "Gather a party in the Forgotten Realms and decide who to trust as a parasite unlocks dangerous new powers.",
                    "Larian Studios", "Larian Studios", List.of("RPG", "Strategy"), List.of("PC", "PS5", "Xbox Series X|S", "Mac")),
            new Game(1942, 292030, "The Witcher 3: Wild Hunt", "2015-05-19", 9.4, 5564,
                    "A monster hunter crosses war-torn kingdoms in search of his adopted daughter before a spectral army finds her.",
                    "CD Projekt Red", "CD Projekt", List.of("RPG", "Adventure"), List.of("PC", "PS5", "PS4", "Xbox Series X|S", "Xbox One", "Switch")),
            new Game(25076, 1174180, "Red Dead Redemption 2", "2018-10-26", 9.3, 3966,
                    "Arthur Morgan and his outlaw gang flee a failed robbery as their way of life closes in around them.",
                    "Rockstar Games", "Rockstar Games", List.of("Adventure", "Shooter"), List.of("PC", "PS4", "Xbox One")),
            new Game(119133, 1245620, "Elden Ring", "2022-02-25", 9.3, 2372,
                    "Return as one of the Tarnished and explore the Lands Between to claim the power of the shattered Elden Ring.",
                    "FromSoftware", "Bandai Namco Entertainment", List.of("RPG", "Adventure"), List.of("PC", "PS5", "PS4", "Xbox Series X|S", "Xbox One")),
            new Game(26472, 632470, "Disco Elysium", "2019-10-15", 9.3, 1230,
                    "An amnesiac detective investigates a murder in a city on the edge of revolt while piecing together his own life.",
                    "ZA/UM", "ZA/UM", List.of("RPG", "Adventure"), List.of("PC")),
            new Game(19560, 1593500, "God of War", "2018-04-20", 9.2, 3668,
                    "Kratos and his son Atreus travel through the Norse realms to fulfill a family promise.",
                    "Santa Monica Studio", "Sony Interactive Entertainment", List.of("Action", "Adventure"), List.of("PS4", "PC")),
            new Game(7263, 367520, "Hollow Knight", "2017-02-24", 9.2, 2291,
                    "Descend into Hallownest, where a fallen kingdom of insects hides the source of a spreading infection.",
                    "Team Cherry", "Team Cherry", List.of("Platformer", "Adventure"), List.of("PC", "Switch", "PS4", "Xbox One", "Mac", "Linux")),
            new Game(72, 620, "Portal 2", "2011-04-18", 9.1, 4560,
                    "Use linked portals to escape the Aperture labs and solve their increasingly elaborate physics puzzles.",
                    "Valve", "Valve", List.of("Puzzle", "Platformer"), List.of("PC", "Switch", "PS3", "Xbox 360", "Mac", "Linux")),
            new Game(1020, 271590, "Grand Theft Auto V", "2013-09-17", 9.0, 6078,
                    "Three criminals with very different lives team up for a series of heists in Los Santos.",
                    "Rockstar North", "Rockstar Games", List.of("Adventure", "Shooter"), List.of("PC", "PS5", "PS4", "PS3", "Xbox Series X|S", "Xbox One", "Xbox 360")),
            new Game(11208, 524220, "NieR:Automata", "2017-02-23", 9.0, 1594,
                    "Android soldiers fighting to reclaim Earth encounter machines that raise questions about the war and their orders.",
                    "PlatinumGames", "Square Enix", List.of("RPG", "Action"), List.of("PC", "PS4", "Xbox One", "Switch")),
            new Game(76882, 814380, "Sekiro: Shadows Die Twice", "2019-03-22", 9.0, 1428,
                    "A shinobi with a prosthetic arm fights to reclaim his young lord in a fantastical Sengoku-era Japan.",
                    "FromSoftware", "Activision", List.of("Action", "Adventure"), List.of("PC", "PS4", "Xbox One")),
            new Game(113112, 1145360, "Hades", "2020-09-17", 8.9, 1800,
                    "Zagreus tries to escape the Underworld with help from Olympian gods and new abilities on each run.",
                    "Supergiant Games", "Supergiant Games", List.of("Roguelike", "Action"), List.of("PC", "Switch", "PS5", "PS4", "Xbox Series X|S", "Xbox One")),
            new Game(472, 72850, "The Elder Scrolls V: Skyrim", "2011-11-11", 8.8, 4393,
                    "Explore Skyrim as the Dragonborn and learn why dragons have returned to a province torn by civil war.",
                    "Bethesda Game Studios", "Bethesda Softworks", List.of("RPG", "Adventure"), List.of("PC", "PS3", "Xbox 360")),
            new Game(135243, 1426210, "It Takes Two", "2021-03-26", 8.8, 1199,
                    "A couple turned into tiny dolls must work together through puzzles built around their home and relationship.",
                    "Hazelight Studios", "Electronic Arts", List.of("Platformer", "Adventure"), List.of("PC", "PS5", "PS4", "Xbox Series X|S", "Xbox One", "Switch"))
    );

    private CuratedGames() {}

    static String canonicalTitle(String query) {
        String key = IgdbService.normalizeTitle(query);
        return CATALOG.stream().map(Game::title).filter(title -> IgdbService.normalizeTitle(title).equals(key))
                .findFirst().orElse(query);
    }

    static List<MediaItemDTO> items() {
        return CATALOG.stream().map(Game::toMediaItem).toList();
    }

    private record Game(int igdbId, int steamId, String title, String firstRelease, double score, int votes,
                        String pitch, String developer, String publisher, List<String> genres, List<String> platforms) {
        MediaItemDTO toMediaItem() {
            LocalDate release = LocalDate.parse(firstRelease);
            String art = "https://cdn.cloudflare.steamstatic.com/steam/apps/" + steamId + "/";
            MediaItemDTO item = MediaItemDTO.builder()
                    .externalId(Integer.toString(igdbId))
                    .mediaType(MediaType.GAME)
                    .title(title)
                    .releaseYear(release.getYear())
                    .releaseDate(release)
                    .coverImage(art + "library_600x900.jpg")
                    .backdropImage(art + "library_hero.jpg")
                    .description(pitch)
                    .creatorsJson(List.of(developer))
                    .genresJson(genres)
                    .platformsJson(platforms)
                    .build();
            item.setPublishersJson(List.of(publisher));
            item.setVoteAverage(score);
            item.setVoteCount(votes);
            return item;
        }
    }
}
