using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.Discover.Configuration;
using Jellyfin.Plugin.Discover.Services;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Jellyfin.Plugin.Discover.Tests;

public class SeerrDiscoverServiceTests
{
    private sealed class StubHttpMessageHandler : HttpMessageHandler
    {
        private readonly Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> _handler;
        public List<(HttpMethod Method, Uri Uri, string? ApiKey, string? ApiUser, string? Body)> Calls { get; } = [];

        public StubHttpMessageHandler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> handler)
        {
            _handler = handler;
        }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var body = request.Content is not null ? await request.Content.ReadAsStringAsync(cancellationToken) : null;
            var apiKey = request.Headers.TryGetValues("X-Api-Key", out var k) ? k.FirstOrDefault() : null;
            var apiUser = request.Headers.TryGetValues("X-Api-User", out var u) ? u.FirstOrDefault() : null;
            Calls.Add((request.Method, request.RequestUri!, apiKey, apiUser, body));
            return await _handler(request, cancellationToken);
        }
    }

    private sealed class StubFactory(HttpClient client) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => client;
    }

    private static HttpResponseMessage JsonResp(HttpStatusCode status, string json)
        => new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };

    private static readonly Guid TestUserId = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");

    private static (SeerrDiscoverService Service, StubHttpMessageHandler Handler, Guid UserId) CreateService(
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> handler,
        Action<PluginConfiguration>? configure = null)
    {
        var userId = TestUserId;
        var cfg = new PluginConfiguration
        {
            SeerrUrl = "http://seerr:5055",
            SeerrApiKey = "secret-seerr-key",
            ReleaseRegion = "ANY",
            RequireDigitalRelease = true,
            FilterBudgetMs = 2000
        };
        configure?.Invoke(cfg);

        var stub = new StubHttpMessageHandler(handler);
        var client = new HttpClient(stub);
        var now = new DateTimeOffset(2026, 12, 17, 12, 0, 0, TimeSpan.Zero);
        var cache = new ReleaseMetadataCache(100, TimeSpan.FromHours(24), TimeSpan.FromHours(1), () => now);
        var service = new SeerrDiscoverService(
            new StubFactory(client),
            cache,
            NullLogger<SeerrDiscoverService>.Instance,
            () => cfg,
            () => now,
            4);

        return (service, stub, userId);
    }

    [Fact]
    public async Task Browse_FiltersNonDigitalMoviesAndPreservesLibraryLinks()
    {
        var (svc, stub, uid) = CreateService((req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path == $"/api/v1/user/jellyfin/{TestUserId:N}")
                return Task.FromResult(JsonResp(HttpStatusCode.OK, $$"""{"id":8,"jellyfinUserId":"{{TestUserId:N}}"}"""));
            if (path == "/api/v1/discover/movies")
                return Task.FromResult(JsonResp(HttpStatusCode.OK, """
                    {"totalPages":2,"results":[
                      {"id":1,"mediaType":"movie","title":"Digital Owned","voteAverage":8.2,"voteCount":1500,"releaseDate":"2024-01-01","posterPath":"/a.jpg","mediaInfo":{"status":5,"jellyfinMediaId":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}},
                      {"id":2,"mediaType":"movie","title":"Physical Only","voteAverage":8.5,"voteCount":2000,"releaseDate":"2024-01-01"},
                      {"id":3,"mediaType":"movie","title":"Adult Movie","adult":true,"voteAverage":9.0,"voteCount":2000,"releaseDate":"2024-01-01"}
                    ]}
                    """));
            if (path == "/api/v1/movie/1")
                return Task.FromResult(JsonResp(HttpStatusCode.OK, """{"id":1,"releases":{"results":[{"iso_3166_1":"US","release_dates":[{"type":4,"release_date":"2024-03-01"}]}]}}"""));
            if (path == "/api/v1/movie/2")
                return Task.FromResult(JsonResp(HttpStatusCode.OK, """{"id":2,"releases":{"results":[{"iso_3166_1":"US","release_dates":[{"type":5,"release_date":"2024-03-01"}]}]}}"""));
            return Task.FromResult(JsonResp(HttpStatusCode.NotFound, "{}"));
        });

        var result = await svc.BrowseAsync(uid, "movie", "acclaimed", 1, CancellationToken.None);

        Assert.Single(result.Items);
        Assert.Equal(1, result.Items[0].Id);
        Assert.Equal(5, result.Items[0].Status);
        Assert.Equal("bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", result.Items[0].LibraryId);
        Assert.All(stub.Calls.Skip(1), c => Assert.Equal("8", c.ApiUser));
        Assert.DoesNotContain(stub.Calls, c => c.Method == HttpMethod.Post);
    }

    [Fact]
    public async Task UnmappedUser_IsRejectedWith403WithoutCallingDiscover()
    {
        var (svc, stub, uid) = CreateService((req, _) =>
        {
            if (req.RequestUri!.AbsolutePath.StartsWith("/api/v1/user/jellyfin/"))
                return Task.FromResult(JsonResp(HttpStatusCode.NotFound, "{}"));
            throw new InvalidOperationException("Should not call downstream");
        });

        var ex = await Assert.ThrowsAsync<DiscoverException>(() => svc.BrowseAsync(uid, "movie", "acclaimed", 1, CancellationToken.None));
        Assert.Equal(403, ex.StatusCode);
        Assert.Single(stub.Calls);
    }

    [Fact]
    public async Task RequestTv_AllowsOnlyAiredUnrequestedSeasonsAndNeverRetries()
    {
        var (svc, stub, uid) = CreateService((req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path == $"/api/v1/user/jellyfin/{TestUserId:N}")
                return Task.FromResult(JsonResp(HttpStatusCode.OK, $$"""{"id":8,"jellyfinUserId":"{{TestUserId:N}}"}"""));
            if (path == "/api/v1/tv/9")
                return Task.FromResult(JsonResp(HttpStatusCode.OK, """
                    {"id":9,"firstAirDate":"2020-01-01","seasons":[
                      {"seasonNumber":0,"airDate":"2020-01-01"},
                      {"seasonNumber":1,"airDate":"2020-01-01"},
                      {"seasonNumber":2,"airDate":"2021-01-01"},
                      {"seasonNumber":3,"airDate":"2099-01-01"}
                    ],"mediaInfo":{"seasons":[{"seasonNumber":1,"status":5}]}}
                    """));
            if (path == "/api/v1/request")
                return Task.FromResult(JsonResp(HttpStatusCode.Created, """{"id":42}"""));
            return Task.FromResult(JsonResp(HttpStatusCode.NotFound, "{}"));
        });

        var status = await svc.GetItemStatusAsync(uid, "tv", 9, CancellationToken.None);
        Assert.Equal([2], status.Seasons);

        // Reject specials (0), already available (1), future (3), empty
        foreach (var bad in new[] { Array.Empty<int>(), [0], [1], [3] })
        {
            var ex = await Assert.ThrowsAsync<DiscoverException>(() => svc.RequestTvAsync(uid, 9, bad, CancellationToken.None));
            Assert.Equal(400, ex.StatusCode);
        }

        // Valid request sends deduplicated [2] once
        await svc.RequestTvAsync(uid, 9, [2, 2], CancellationToken.None);
        var posts = stub.Calls.Where(c => c.Method == HttpMethod.Post).ToList();
        Assert.Single(posts);
        Assert.Equal("8", posts[0].ApiUser);
        using var sent = JsonDocument.Parse(posts[0].Body!);
        Assert.Equal([2], sent.RootElement.GetProperty("seasons").EnumerateArray().Select(e => e.GetInt32()).ToArray());
    }

    [Fact]
    public async Task RequestMovie_RechecksDigitalReleaseAndNeverRetriesFailedWrite()
    {
        var (svc, stub, uid) = CreateService((req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path == $"/api/v1/user/jellyfin/{TestUserId:N}")
                return Task.FromResult(JsonResp(HttpStatusCode.OK, $$"""{"id":8,"jellyfinUserId":"{{TestUserId:N}}"}"""));
            if (path == "/api/v1/movie/2")
                return Task.FromResult(JsonResp(HttpStatusCode.OK, """{"id":2,"releases":{"results":[{"iso_3166_1":"US","release_dates":[{"type":5,"release_date":"2024-01-01"}]}]}}"""));
            if (path == "/api/v1/movie/1")
                return Task.FromResult(JsonResp(HttpStatusCode.OK, """{"id":1,"releases":{"results":[{"iso_3166_1":"US","release_dates":[{"type":4,"release_date":"2024-01-01"}]}]}}"""));
            if (path == "/api/v1/request")
                throw new HttpRequestException("connection reset");
            return Task.FromResult(JsonResp(HttpStatusCode.NotFound, "{}"));
        });

        var nonDigital = await Assert.ThrowsAsync<DiscoverException>(() => svc.RequestMovieAsync(uid, 2, CancellationToken.None));
        Assert.Equal(400, nonDigital.StatusCode);

        var failedWrite = await Assert.ThrowsAsync<DiscoverException>(() => svc.RequestMovieAsync(uid, 1, CancellationToken.None));
        Assert.Equal(502, failedWrite.StatusCode);
        Assert.Single(stub.Calls, c => c.Method == HttpMethod.Post);
    }

    [Fact]
    public async Task TestConnection_ReportsActionableDiagnosticsForBadKeyUninitializedAndMissingUsers()
    {
        var otherUser = Guid.Parse("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");

        // 1. Detects 32-char Jellyfin/Radarr/Sonarr key pasted by mistake
        var (svcBadKey, _, uid) = CreateService((req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path == "/api/v1/status") return Task.FromResult(JsonResp(HttpStatusCode.OK, """{"version":"3.5.2"}"""));
            if (path == "/api/v1/settings/public") return Task.FromResult(JsonResp(HttpStatusCode.OK, """{"initialized":true}"""));
            if (path == "/api/v1/user") return Task.FromResult(JsonResp(HttpStatusCode.Forbidden, """{"status":403}"""));
            return Task.FromResult(JsonResp(HttpStatusCode.NotFound, "{}"));
        });
        var badKeyRes = await svcBadKey.TestConnectionAsync("http://seerr:5055", "a".repeat32(), [(uid, "root")], CancellationToken.None);
        Assert.False(badKeyRes.Ok);
        Assert.Contains(badKeyRes.Checks!, c => c.Name == "Seerr API Key" && c.Detail.Contains("32-character"));

        // 2. Detects uninitialized Seerr wizard
        var (svcUninit, _, _) = CreateService((req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path == "/api/v1/status") return Task.FromResult(JsonResp(HttpStatusCode.OK, """{"version":"3.5.2"}"""));
            if (path == "/api/v1/settings/public") return Task.FromResult(JsonResp(HttpStatusCode.OK, """{"initialized":false}"""));
            return Task.FromResult(JsonResp(HttpStatusCode.NotFound, "{}"));
        });
        var uninitRes = await svcUninit.TestConnectionAsync("http://seerr:5055", "valid-key", [(uid, "root")], CancellationToken.None);
        Assert.False(uninitRes.Ok);
        Assert.Contains(uninitRes.Checks!, c => c.Name == "Seerr Server" && c.Detail.Contains("setup wizard"));

        // 3. Full pass with missing user warning + Radarr/Sonarr verified
        var (svcOk, _, _) = CreateService((req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path == "/api/v1/status") return Task.FromResult(JsonResp(HttpStatusCode.OK, """{"version":"3.5.2"}"""));
            if (path == "/api/v1/settings/public") return Task.FromResult(JsonResp(HttpStatusCode.OK, """{"initialized":true}"""));
            if (path == "/api/v1/user") return Task.FromResult(JsonResp(HttpStatusCode.OK, $$"""{"results":[{"id":1,"jellyfinUserId":"{{uid:N}}"}]}"""));
            if (path == "/api/v1/settings/radarr") return Task.FromResult(JsonResp(HttpStatusCode.OK, """[{"id":0}]"""));
            if (path == "/api/v1/settings/sonarr") return Task.FromResult(JsonResp(HttpStatusCode.OK, """[{"id":0}]"""));
            return Task.FromResult(JsonResp(HttpStatusCode.NotFound, "{}"));
        });
        var okRes = await svcOk.TestConnectionAsync("http://seerr:5055", "valid-seerr-key", [(uid, "root"), (otherUser, "guest")], CancellationToken.None);
        Assert.True(okRes.Ok);
        Assert.Equal(4, okRes.Checks!.Count);
        Assert.Contains(okRes.Checks!, c => c.Name == "Jellyfin Accounts" && c.Status == "warn" && c.Detail.Contains("guest"));
        Assert.Contains(okRes.Checks!, c => c.Name == "Radarr & Sonarr" && c.Status == "ok");
    }

    [Fact]
    public void Dtos_SerializeToCamelCaseUnderJellyfinPascalCaseDefaults()
    {
        var jellyfinOpts = new System.Text.Json.JsonSerializerOptions { PropertyNamingPolicy = null };

        var browseJson = System.Text.Json.JsonSerializer.Serialize(
            new BrowseResponseDto([["acclaimed", "Top Rated"]], true, [new DiscoverCardDto(1, "movie", "Heat", "desc", 8.0, "1995", "/p.jpg", "/b.jpg", 5, "abc")]),
            jellyfinOpts);
        Assert.Contains("\"shelves\":", browseJson);
        Assert.Contains("\"more\":true", browseJson);
        Assert.Contains("\"items\":[{\"id\":1,\"type\":\"movie\",\"title\":\"Heat\"", browseJson);
        Assert.Contains("\"libraryId\":\"abc\"", browseJson);

        var statusJson = System.Text.Json.JsonSerializer.Serialize(
            new ItemStatusDto(4, "xyz", "/b.jpg", [1, 2]),
            jellyfinOpts);
        Assert.Contains("\"status\":4", statusJson);
        Assert.Contains("\"libraryId\":\"xyz\"", statusJson);
        Assert.Contains("\"seasons\":[1,2]", statusJson);

        var diagJson = System.Text.Json.JsonSerializer.Serialize(
            new TestConnectionResultDto(true, "ok", "3.5.2", [new DiagnosticCheckDto("Server", "ok", "good")]),
            jellyfinOpts);
        Assert.Contains("\"ok\":true", diagJson);
        Assert.Contains("\"message\":\"ok\"", diagJson);
        Assert.Contains("\"checks\":[{\"name\":\"Server\",\"status\":\"ok\",\"detail\":\"good\"}]", diagJson);
    }

    [Fact]
    public void BuildSeerrDiscoverPath_RatingFilterOffByDefault_AndAppliesConfiguredFloorsWhenEnabled()
    {
        var today = new DateOnly(2026, 12, 17);
        var defaultCfg = new PluginConfiguration();
        var defaultUrl = ShelfCatalog.BuildSeerrDiscoverPath("movie", "trending", 1, today, defaultCfg);
        Assert.DoesNotContain("voteAverageGte=", defaultUrl);
        Assert.DoesNotContain("voteCountGte=", defaultUrl);

        var strictCfg = new PluginConfiguration
        {
            EnableRatingFilter = true,
            MinRating = 7.4,
            MinVoteCount = 350
        };
        var strictUrl = ShelfCatalog.BuildSeerrDiscoverPath("movie", "trending", 1, today, strictCfg);
        Assert.Contains("voteAverageGte=7.4", strictUrl);
        Assert.Contains("voteCountGte=350", strictUrl);
    }

    [Fact]
    public async Task BrowseAsync_Recommended_MergesSeedsExcludesLibraryAndRanksOverlapFirst()
    {
        var jfGuid = Guid.Parse("a1b2c3d4-e5f6-4789-abcd-ef0123456789");
        var handler = new StubHttpMessageHandler((req, _) =>
        {
            var path = req.RequestUri!.PathAndQuery;
            if (path.StartsWith("/api/v1/user/jellyfin/"))
                return Task.FromResult(JsonResp(HttpStatusCode.OK, $"{{\"id\": 7, \"jellyfinUserId\": \"{jfGuid:N}\"}}"));
            if (path.StartsWith("/api/v1/tv/10/recommendations"))
                return Task.FromResult(JsonResp(HttpStatusCode.OK, "{\"totalPages\": 2, \"results\": [" +
                    "{\"id\": 101, \"name\": \"Already In Library\", \"firstAirDate\": \"2020-01-01\", \"voteAverage\": 9.0, \"voteCount\": 500, \"posterPath\": \"/a.jpg\"}," +
                    "{\"id\": 202, \"name\": \"Overlap Show\", \"firstAirDate\": \"2021-01-01\", \"voteAverage\": 7.9, \"voteCount\": 300, \"posterPath\": \"/b.jpg\"}," +
                    "{\"id\": 303, \"name\": \"Single Seed Show\", \"firstAirDate\": \"2022-01-01\", \"voteAverage\": 8.5, \"voteCount\": 400, \"posterPath\": \"/c.jpg\"}" +
                    "]}"));
            if (path.StartsWith("/api/v1/tv/20/recommendations"))
                return Task.FromResult(JsonResp(HttpStatusCode.OK, "{\"totalPages\": 2, \"results\": [" +
                    "{\"id\": 202, \"name\": \"Overlap Show\", \"firstAirDate\": \"2021-01-01\", \"voteAverage\": 7.9, \"voteCount\": 300, \"posterPath\": \"/b.jpg\"}" +
                    "]}"));
            return Task.FromResult(JsonResp(HttpStatusCode.NotFound, "{}"));
        });

        var cfg = new PluginConfiguration { SeerrUrl = "http://127.0.0.1:5055", SeerrApiKey = "k", RequireDigitalRelease = false };
        var svc = new SeerrDiscoverService(
            new StubFactory(new HttpClient(handler)),
            new ReleaseMetadataCache(),
            NullLogger<SeerrDiscoverService>.Instance,
            () => cfg,
            () => new DateTimeOffset(2026, 12, 17, 0, 0, 0, TimeSpan.Zero),
            4,
            (_, _) => (new[] { 10, 20 }, new HashSet<int> { 10, 20, 101 }));

        var res = await svc.BrowseAsync(jfGuid, "tv", "recommended", 1, CancellationToken.None);
        Assert.Equal(2, res.Items.Count);
        Assert.Equal(202, res.Items[0].Id);
        Assert.Equal(303, res.Items[1].Id);
        Assert.DoesNotContain(res.Items, x => x.Id == 101);
    }

    [Fact]
    public async Task BrowseAsync_Recommended_FallsBackToTrendingWhenNoSeeds()
    {
        var jfGuid = Guid.Parse("a1b2c3d4-e5f6-4789-abcd-ef0123456789");
        var hitDiscover = false;
        var handler = new StubHttpMessageHandler((req, _) =>
        {
            var path = req.RequestUri!.PathAndQuery;
            if (path.StartsWith("/api/v1/user/jellyfin/"))
                return Task.FromResult(JsonResp(HttpStatusCode.OK, $"{{\"id\": 7, \"jellyfinUserId\": \"{jfGuid:N}\"}}"));
            if (path.StartsWith("/api/v1/discover/tv"))
            {
                hitDiscover = true;
                return Task.FromResult(JsonResp(HttpStatusCode.OK, "{\"totalPages\": 1, \"results\": [" +
                    "{\"id\": 555, \"mediaType\": \"tv\", \"name\": \"Trending Show\", \"firstAirDate\": \"2023-01-01\", \"voteAverage\": 8.1, \"voteCount\": 250, \"posterPath\": \"/t.jpg\"}" +
                    "]}"));
            }
            return Task.FromResult(JsonResp(HttpStatusCode.NotFound, "{}"));
        });

        var cfg = new PluginConfiguration { SeerrUrl = "http://127.0.0.1:5055", SeerrApiKey = "k", RequireDigitalRelease = false };
        var svc = new SeerrDiscoverService(
            new StubFactory(new HttpClient(handler)),
            new ReleaseMetadataCache(),
            NullLogger<SeerrDiscoverService>.Instance,
            () => cfg,
            () => new DateTimeOffset(2026, 12, 17, 0, 0, 0, TimeSpan.Zero),
            4,
            null);

        var res = await svc.BrowseAsync(jfGuid, "tv", "recommended", 1, CancellationToken.None);
        Assert.True(hitDiscover);
        Assert.Single(res.Items);
        Assert.Equal(555, res.Items[0].Id);
    }
}

file static class StringTestExt
{
    public static string repeat32(this string s) => new(s[0], 32);
}
