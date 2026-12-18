using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using Jellyfin.Plugin.Discover.Configuration;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Discover.Services;

public sealed class DiscoverException : Exception
{
    public DiscoverException(int statusCode, string message) : base(message)
    {
        StatusCode = statusCode;
    }

    public int StatusCode { get; }
}

public sealed record DiscoverCardDto(
    [property: JsonPropertyName("id")] int Id,
    [property: JsonPropertyName("type")] string Type,
    [property: JsonPropertyName("title")] string Title,
    [property: JsonPropertyName("overview")] string Overview,
    [property: JsonPropertyName("rating")] double Rating,
    [property: JsonPropertyName("year")] string Year,
    [property: JsonPropertyName("poster")] string? Poster,
    [property: JsonPropertyName("backdrop")] string? Backdrop,
    [property: JsonPropertyName("status")] int? Status,
    [property: JsonPropertyName("libraryId")] string? LibraryId);

public sealed record BrowseResponseDto(
    [property: JsonPropertyName("shelves")] IReadOnlyList<string[]> Shelves,
    [property: JsonPropertyName("more")] bool More,
    [property: JsonPropertyName("items")] IReadOnlyList<DiscoverCardDto> Items);

public sealed record ItemStatusDto(
    [property: JsonPropertyName("status")] int? Status,
    [property: JsonPropertyName("libraryId")] string? LibraryId,
    [property: JsonPropertyName("backdrop")] string? Backdrop,
    [property: JsonPropertyName("seasons")] IReadOnlyList<int>? Seasons);

public sealed record DiagnosticCheckDto(
    [property: JsonPropertyName("name")] string Name,
    [property: JsonPropertyName("status")] string Status,
    [property: JsonPropertyName("detail")] string Detail);

public sealed record TestConnectionResultDto(
    [property: JsonPropertyName("ok")] bool Ok,
    [property: JsonPropertyName("message")] string Message,
    [property: JsonPropertyName("seerrVersion")] string? SeerrVersion = null,
    [property: JsonPropertyName("checks")] IReadOnlyList<DiagnosticCheckDto>? Checks = null);

/// <summary>
/// Server-side Seerr integration with immutable Jellyfin GUID mapping, strict TMDB type 4 digital-release
/// verification, global bounded concurrency, deadline budgets, and single-attempt write safety.
/// </summary>
public sealed partial class SeerrDiscoverService
{
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ReleaseMetadataCache _cache;
    private readonly ILogger<SeerrDiscoverService> _logger;
    private readonly Func<DateTimeOffset> _utcNow;
    private readonly SemaphoreSlim _detailSemaphore;
    private readonly Func<PluginConfiguration> _configProvider;
    private readonly Func<Guid, string, (IReadOnlyList<int> SeedIds, HashSet<int> LibraryIds)> _seedProvider;

    [GeneratedRegex(@"^[a-f0-9]{32}$", RegexOptions.IgnoreCase)]
    private static partial Regex CompactGuidRegex();

    public SeerrDiscoverService(
        IHttpClientFactory httpClientFactory,
        ReleaseMetadataCache cache,
        ILogger<SeerrDiscoverService> logger,
        ILibraryManager libraryManager,
        IUserManager userManager,
        IUserDataManager userDataManager)
        : this(
            httpClientFactory,
            cache,
            logger,
            () => Plugin.Instance?.Configuration ?? new PluginConfiguration(),
            () => DateTimeOffset.UtcNow,
            4,
            (uid, mediaType) => ResolveUserLibrarySeeds(libraryManager, userManager, userDataManager, uid, mediaType))
    {
    }

    public SeerrDiscoverService(
        IHttpClientFactory httpClientFactory,
        ReleaseMetadataCache cache,
        ILogger<SeerrDiscoverService> logger,
        Func<PluginConfiguration> configProvider,
        Func<DateTimeOffset> utcNow,
        int maxDetailConcurrency,
        Func<Guid, string, (IReadOnlyList<int> SeedIds, HashSet<int> LibraryIds)>? seedProvider = null)
    {
        _httpClientFactory = httpClientFactory;
        _cache = cache;
        _logger = logger;
        _configProvider = configProvider;
        _utcNow = utcNow;
        _detailSemaphore = new SemaphoreSlim(Math.Max(1, maxDetailConcurrency), Math.Max(1, maxDetailConcurrency));
        _seedProvider = seedProvider ?? ((_, _) => (Array.Empty<int>(), new HashSet<int>()));
    }

    private static (IReadOnlyList<int> SeedIds, HashSet<int> LibraryIds) ResolveUserLibrarySeeds(
        ILibraryManager libraryManager,
        IUserManager userManager,
        IUserDataManager userDataManager,
        Guid jellyfinUserId,
        string mediaType)
    {
        var libraryIds = new HashSet<int>();
        var user = userManager.GetUserById(jellyfinUserId);
        if (user is null)
        {
            return (Array.Empty<int>(), libraryIds);
        }

        var kind = mediaType == "movie" ? BaseItemKind.Movie : BaseItemKind.Series;
        var items = libraryManager.GetItemList(new InternalItemsQuery(user)
        {
            IncludeItemTypes = [kind],
            Recursive = true,
            IsVirtualItem = false
        });

        var scored = new List<(int TmdbId, int Priority, DateTime SortDate, float Rating)>();
        foreach (var item in items)
        {
            var rawTmdb = item.GetProviderId(MetadataProvider.Tmdb);
            if (!int.TryParse(rawTmdb, out var tmdbId) || tmdbId <= 0)
            {
                continue;
            }

            libraryIds.Add(tmdbId);
            var userData = userDataManager.GetUserData(user, item);
            var isFav = userData?.IsFavorite == true;
            var isPlayed = userData?.Played == true;
            var lastPlayed = userData?.LastPlayedDate ?? DateTime.MinValue;
            var priority = isFav ? 3 : (isPlayed ? 2 : 1);
            var sortDate = lastPlayed != DateTime.MinValue ? lastPlayed : item.DateCreated;
            var rating = item.CommunityRating ?? 0f;
            scored.Add((tmdbId, priority, sortDate, rating));
        }

        var seeds = scored
            .OrderByDescending(x => x.Priority)
            .ThenByDescending(x => x.SortDate)
            .ThenByDescending(x => x.Rating)
            .Select(x => x.TmdbId)
            .Distinct()
            .Take(4)
            .ToList();

        return (seeds, libraryIds);
    }

    public static bool TryValidateSeerrUrl(string? raw, out string normalized)
    {
        normalized = string.Empty;
        if (string.IsNullOrWhiteSpace(raw))
        {
            return false;
        }

        if (!Uri.TryCreate(raw.Trim(), UriKind.Absolute, out var uri))
        {
            return false;
        }

        if (uri.Scheme is not ("http" or "https"))
        {
            return false;
        }

        if (!string.IsNullOrEmpty(uri.UserInfo) || !string.IsNullOrEmpty(uri.Query) || !string.IsNullOrEmpty(uri.Fragment))
        {
            return false;
        }

        normalized = uri.ToString().TrimEnd('/');
        return true;
    }

    private (string SeerrUrl, string SeerrKey, string? Region, PluginConfiguration Config) RequireConfig()
    {
        var cfg = _configProvider();
        if (!TryValidateSeerrUrl(cfg.SeerrUrl, out var seerrUrl) || string.IsNullOrWhiteSpace(cfg.SeerrApiKey))
        {
            throw new DiscoverException(503, "Discover is not configured. Set Seerr URL and API Key in Jellyfin Dashboard -> Plugins -> Discover.");
        }

        return (seerrUrl, cfg.SeerrApiKey.Trim(), DigitalReleaseEvaluator.NormalizeRegion(cfg.ReleaseRegion), cfg);
    }

    private HttpClient CreateClient() => _httpClientFactory.CreateClient(PluginServiceRegistrator.SeerrHttpClientName);

    /// <summary>
    /// Maps an authenticated Jellyfin user GUID to their exact Seerr user ID (never falls back to admin).
    /// </summary>
    private async Task<int> ResolveSeerrUserIdAsync(string seerrUrl, string seerrKey, Guid jellyfinUserId, CancellationToken ct)
    {
        var compactGuid = jellyfinUserId.ToString("N");
        using var req = new HttpRequestMessage(HttpMethod.Get, $"{seerrUrl}/api/v1/user/jellyfin/{compactGuid}");
        req.Headers.Add("X-Api-Key", seerrKey);
        req.Headers.Add("Accept", "application/json");

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(5));

        HttpResponseMessage resp;
        try
        {
            resp = await CreateClient().SendAsync(req, HttpCompletionOption.ResponseHeadersRead, timeoutCts.Token).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new DiscoverException(504, "Seerr user lookup timed out.");
        }
        catch (HttpRequestException)
        {
            throw new DiscoverException(502, "Could not reach Seerr.");
        }

        using (resp)
        {
            if (resp.StatusCode == HttpStatusCode.NotFound)
            {
                throw new DiscoverException(403, "This Jellyfin account is not imported in Seerr yet.");
            }

            if (!resp.IsSuccessStatusCode)
            {
                throw new DiscoverException(502, "Seerr rejected credentials or failed to look up account.");
            }

            using var doc = await JsonDocument.ParseAsync(
                await resp.Content.ReadAsStreamAsync(timeoutCts.Token).ConfigureAwait(false),
                cancellationToken: timeoutCts.Token).ConfigureAwait(false);

            var root = doc.RootElement;
            if (!root.TryGetProperty("id", out var idEl) || !idEl.TryGetInt32(out var seerrUserId) || seerrUserId <= 0)
            {
                throw new DiscoverException(403, "Invalid Seerr user mapping.");
            }

            if (!root.TryGetProperty("jellyfinUserId", out var jfIdEl) ||
                jfIdEl.ValueKind != JsonValueKind.String ||
                !string.Equals(jfIdEl.GetString()!.Replace("-", "", StringComparison.Ordinal), compactGuid, StringComparison.OrdinalIgnoreCase))
            {
                throw new DiscoverException(403, "Seerr account mapping mismatch.");
            }

            return seerrUserId;
        }
    }

    private async Task<JsonDocument> SeerrGetJsonAsync(string seerrUrl, string seerrKey, int seerrUserId, string path, TimeSpan timeout, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, $"{seerrUrl}{path}");
        req.Headers.Add("X-Api-Key", seerrKey);
        req.Headers.Add("X-Api-User", seerrUserId.ToString());
        req.Headers.Add("Accept", "application/json");

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(timeout);

        HttpResponseMessage resp;
        try
        {
            resp = await CreateClient().SendAsync(req, HttpCompletionOption.ResponseHeadersRead, timeoutCts.Token).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new DiscoverException(504, "Seerr timed out.");
        }
        catch (HttpRequestException)
        {
            throw new DiscoverException(502, "Could not reach Seerr.");
        }

        using (resp)
        {
            if (resp.StatusCode != HttpStatusCode.OK)
            {
                var status = (int)resp.StatusCode >= 400 ? (int)resp.StatusCode : 502;
                throw new DiscoverException(status, "Seerr could not load these titles.");
            }

            return await JsonDocument.ParseAsync(
                await resp.Content.ReadAsStreamAsync(timeoutCts.Token).ConfigureAwait(false),
                cancellationToken: timeoutCts.Token).ConfigureAwait(false);
        }
    }

    public async Task<BrowseResponseDto> BrowseAsync(Guid jellyfinUserId, string mediaType, string shelfId, int page, CancellationToken ct)
    {
        if (mediaType is not ("movie" or "tv") ||
            !ShelfCatalog.Shelves.TryGetValue(shelfId, out var shelfDef) ||
            (mediaType == "movie" ? shelfDef.Movie : shelfDef.Tv) is null ||
            page < 1 || page > 500)
        {
            throw new DiscoverException(400, "Invalid browse selection.");
        }

        var (seerrUrl, seerrKey, region, cfg) = RequireConfig();
        var seerrUserId = await ResolveSeerrUserIdAsync(seerrUrl, seerrKey, jellyfinUserId, ct).ConfigureAwait(false);
        var todayUtc = DateOnly.FromDateTime(_utcNow().UtcDateTime);

        if (shelfId == "recommended")
        {
            var rec = await BrowseRecommendedAsync(
                jellyfinUserId, mediaType, page, seerrUrl, seerrKey, seerrUserId, region, todayUtc, cfg, ct).ConfigureAwait(false);
            if (rec is not null)
            {
                return rec;
            }
            // Fall back to Trending when the user has no library/watch history seeds yet.
            shelfId = "trending";
            shelfDef = ShelfCatalog.Shelves[shelfId];
        }

        var discoverPath = ShelfCatalog.BuildSeerrDiscoverPath(mediaType, shelfId, page, todayUtc, cfg);
        using var feedDoc = await SeerrGetJsonAsync(seerrUrl, seerrKey, seerrUserId, discoverPath, TimeSpan.FromSeconds(5), ct).ConfigureAwait(false);

        var root = feedDoc.RootElement;
        var totalPages = root.TryGetProperty("totalPages", out var tpEl) && tpEl.TryGetInt32(out var tp) ? tp : page;
        var resultsEl = root.TryGetProperty("results", out var resEl) && resEl.ValueKind == JsonValueKind.Array
            ? resEl
            : default;

        var shelfSpec = mediaType == "movie" ? shelfDef.Movie! : shelfDef.Tv!;
        var candidates = new List<RawMediaCandidate>();
        var seenIds = new HashSet<int>();

        if (resultsEl.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in resultsEl.EnumerateArray())
            {
                if (item.ValueKind != JsonValueKind.Object) continue;
                if (item.TryGetProperty("adult", out var adultEl) && adultEl.ValueKind == JsonValueKind.True) continue;
                if (item.TryGetProperty("video", out var videoEl) && videoEl.ValueKind == JsonValueKind.True) continue;
                if (!item.TryGetProperty("id", out var idEl) || !idEl.TryGetInt32(out var id) || id <= 0) continue;
                if (!seenIds.Add(id)) continue;

                var mt = item.TryGetProperty("mediaType", out var mtEl) && mtEl.ValueKind == JsonValueKind.String
                    ? mtEl.GetString()
                    : mediaType;
                if (mt != mediaType) continue;

                if (!item.TryGetProperty("voteAverage", out var vaEl) || !vaEl.TryGetDouble(out var voteAverage)) continue;
                if (!item.TryGetProperty("voteCount", out var vcEl) || !vcEl.TryGetInt32(out var voteCount) || voteCount <= 0) continue;

                int? status = null;
                string? libraryId = null;
                if (item.TryGetProperty("mediaInfo", out var miEl) && miEl.ValueKind == JsonValueKind.Object)
                {
                    if (miEl.TryGetProperty("status", out var stEl) && stEl.TryGetInt32(out var stVal))
                    {
                        if (stVal == 6) continue; // Blocklisted in Seerr
                        status = stVal;
                    }

                    libraryId = ExtractLibraryId(miEl);
                }

                if (item.TryGetProperty("genreIds", out var genresEl) && genresEl.ValueKind == JsonValueKind.Array)
                {
                    var excluded = false;
                    foreach (var gEl in genresEl.EnumerateArray())
                    {
                        if (!gEl.TryGetInt32(out var gid)) continue;
                        if (mediaType == "tv" && ShelfCatalog.IsExcludedTvGenre(gid)) { excluded = true; break; }
                        if (shelfSpec.DropMusic && gid == 10402) { excluded = true; break; }
                    }
                    if (excluded) continue;
                }

                var dateStr = mediaType == "movie"
                    ? GetOptionalString(item, "releaseDate")
                    : GetOptionalString(item, "firstAirDate");

                if (mediaType == "tv" && !DigitalReleaseEvaluator.IsAiredTvShow(dateStr, todayUtc))
                {
                    continue;
                }

                var title = GetOptionalString(item, "title") ?? GetOptionalString(item, "name") ?? string.Empty;
                if (string.IsNullOrWhiteSpace(title)) continue;

                candidates.Add(new RawMediaCandidate(
                    id,
                    mediaType,
                    title,
                    GetOptionalString(item, "overview") ?? string.Empty,
                    voteAverage,
                    voteCount,
                    dateStr is not null && dateStr.Length >= 4 ? dateStr[..4] : string.Empty,
                    ShelfCatalog.SanitizeImagePath(GetOptionalString(item, "posterPath")),
                    ShelfCatalog.SanitizeImagePath(GetOptionalString(item, "backdropPath")),
                    status,
                    libraryId));
            }
        }

        List<RawMediaCandidate> eligible;
        if (mediaType == "movie" && cfg.RequireDigitalRelease)
        {
            eligible = await FilterDigitalMoviesAsync(candidates, seerrUrl, seerrKey, seerrUserId, region, todayUtc, cfg.FilterBudgetMs, ct).ConfigureAwait(false);
        }
        else
        {
            eligible = candidates;
        }

        IEnumerable<RawMediaCandidate> ordered = (cfg.EnableRatingFilter || shelfId is "acclaimed" or "classics")
            ? eligible.OrderByDescending(c => ShelfCatalog.BayesianScore(c.VoteAverage, c.VoteCount))
            : eligible;

        var cards = ordered
            .Select(c => new DiscoverCardDto(c.Id, c.Type, c.Title, c.Overview, c.VoteAverage, c.Year, c.Poster, c.Backdrop, c.Status, c.LibraryId))
            .ToList();

        var availableShelves = ShelfCatalog.Shelves.Values
            .Where(s => (mediaType == "movie" ? s.Movie : s.Tv) is not null)
            .Select(s => new[] { s.Id, s.Label })
            .ToList();

        return new BrowseResponseDto(availableShelves, page < Math.Min(totalPages, 500), cards);
    }

    private async Task<BrowseResponseDto?> BrowseRecommendedAsync(
        Guid jellyfinUserId,
        string mediaType,
        int page,
        string seerrUrl,
        string seerrKey,
        int seerrUserId,
        string? region,
        DateOnly todayUtc,
        PluginConfiguration cfg,
        CancellationToken ct)
    {
        var (seedIds, libraryIds) = _seedProvider(jellyfinUserId, mediaType);
        if (seedIds.Count == 0)
        {
            return null;
        }

        var seedSet = new HashSet<int>(seedIds);
        var endpointPrefix = mediaType == "movie" ? "/api/v1/movie" : "/api/v1/tv";

        var tasks = seedIds.Select(async seedId =>
        {
            await _detailSemaphore.WaitAsync(ct).ConfigureAwait(false);
            try
            {
                using var doc = await SeerrGetJsonAsync(
                    seerrUrl,
                    seerrKey,
                    seerrUserId,
                    $"{endpointPrefix}/{seedId}/recommendations?page={page}",
                    TimeSpan.FromSeconds(5),
                    ct).ConfigureAwait(false);

                var list = new List<RawMediaCandidate>();
                var hasMore = doc.RootElement.TryGetProperty("totalPages", out var tpEl) &&
                              tpEl.TryGetInt32(out var tp) &&
                              page < Math.Min(tp, 10);

                if (doc.RootElement.TryGetProperty("results", out var resEl) && resEl.ValueKind == JsonValueKind.Array)
                {
                    foreach (var item in resEl.EnumerateArray())
                    {
                        if (item.ValueKind != JsonValueKind.Object) continue;
                        if (item.TryGetProperty("adult", out var adultEl) && adultEl.ValueKind == JsonValueKind.True) continue;
                        if (item.TryGetProperty("video", out var videoEl) && videoEl.ValueKind == JsonValueKind.True) continue;
                        if (!item.TryGetProperty("id", out var idEl) || !idEl.TryGetInt32(out var id) || id <= 0) continue;
                        if (seedSet.Contains(id) || libraryIds.Contains(id)) continue;

                        var voteAverage = item.TryGetProperty("voteAverage", out var vaEl) && vaEl.TryGetDouble(out var va) ? va : 0.0;
                        var voteCount = item.TryGetProperty("voteCount", out var vcEl) && vcEl.TryGetInt32(out var vc) ? vc : 0;

                        if (cfg.EnableRatingFilter)
                        {
                            var minRating = Math.Clamp(cfg.MinRating, 0.0, 10.0);
                            var minVotes = Math.Max(0, cfg.MinVoteCount);
                            if (voteAverage < minRating || voteCount < minVotes) continue;
                        }

                        int? status = null;
                        string? libraryId = null;
                        if (item.TryGetProperty("mediaInfo", out var miEl) && miEl.ValueKind == JsonValueKind.Object)
                        {
                            if (miEl.TryGetProperty("status", out var stEl) && stEl.TryGetInt32(out var stVal))
                            {
                                if (stVal is 4 or 5 or 6) continue;
                                status = stVal;
                            }
                            libraryId = ExtractLibraryId(miEl);
                        }

                        if (item.TryGetProperty("genreIds", out var genresEl) && genresEl.ValueKind == JsonValueKind.Array)
                        {
                            var excluded = false;
                            foreach (var gEl in genresEl.EnumerateArray())
                            {
                                if (gEl.TryGetInt32(out var gid) && mediaType == "tv" && ShelfCatalog.IsExcludedTvGenre(gid))
                                {
                                    excluded = true;
                                    break;
                                }
                            }
                            if (excluded) continue;
                        }

                        var dateStr = mediaType == "movie"
                            ? GetOptionalString(item, "releaseDate")
                            : GetOptionalString(item, "firstAirDate");

                        if (mediaType == "tv" && !DigitalReleaseEvaluator.IsAiredTvShow(dateStr, todayUtc))
                        {
                            continue;
                        }

                        var title = GetOptionalString(item, "title") ?? GetOptionalString(item, "name") ?? string.Empty;
                        if (string.IsNullOrWhiteSpace(title)) continue;

                        list.Add(new RawMediaCandidate(
                            id,
                            mediaType,
                            title,
                            GetOptionalString(item, "overview") ?? string.Empty,
                            voteAverage,
                            voteCount,
                            dateStr is not null && dateStr.Length >= 4 ? dateStr[..4] : string.Empty,
                            ShelfCatalog.SanitizeImagePath(GetOptionalString(item, "posterPath")),
                            ShelfCatalog.SanitizeImagePath(GetOptionalString(item, "backdropPath")),
                            status,
                            libraryId));
                    }
                }

                return (Items: list, HasMore: hasMore);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _logger.LogDebug(ex, "Seerr recommendations lookup failed for seed {SeedId}", seedId);
                return (Items: new List<RawMediaCandidate>(), HasMore: false);
            }
            finally
            {
                _detailSemaphore.Release();
            }
        });

        var batchResults = await Task.WhenAll(tasks).ConfigureAwait(false);
        var byId = new Dictionary<int, (RawMediaCandidate Candidate, int Hits)>();
        var anyMore = false;
        foreach (var batch in batchResults)
        {
            if (batch.HasMore) anyMore = true;
            foreach (var c in batch.Items)
            {
                if (byId.TryGetValue(c.Id, out var existing))
                {
                    byId[c.Id] = (existing.Candidate, existing.Hits + 1);
                }
                else
                {
                    byId[c.Id] = (c, 1);
                }
            }
        }

        if (byId.Count == 0)
        {
            return null;
        }

        var merged = byId.Values
            .OrderByDescending(x => x.Hits)
            .ThenByDescending(x => cfg.EnableRatingFilter ? ShelfCatalog.BayesianScore(x.Candidate.VoteAverage, x.Candidate.VoteCount) : x.Candidate.VoteAverage)
            .Select(x => x.Candidate)
            .Take(24)
            .ToList();

        List<RawMediaCandidate> eligible;
        if (mediaType == "movie" && cfg.RequireDigitalRelease)
        {
            eligible = await FilterDigitalMoviesAsync(merged, seerrUrl, seerrKey, seerrUserId, region, todayUtc, cfg.FilterBudgetMs, ct).ConfigureAwait(false);
        }
        else
        {
            eligible = merged;
        }

        if (eligible.Count == 0)
        {
            return null;
        }

        var cards = eligible
            .Select(c => new DiscoverCardDto(c.Id, c.Type, c.Title, c.Overview, c.VoteAverage, c.Year, c.Poster, c.Backdrop, c.Status, c.LibraryId))
            .ToList();

        var availableShelves = ShelfCatalog.Shelves.Values
            .Where(s => (mediaType == "movie" ? s.Movie : s.Tv) is not null)
            .Select(s => new[] { s.Id, s.Label })
            .ToList();

        return new BrowseResponseDto(availableShelves, anyMore, cards);
    }

    private async Task<List<RawMediaCandidate>> FilterDigitalMoviesAsync(
        List<RawMediaCandidate> candidates,
        string seerrUrl,
        string seerrKey,
        int seerrUserId,
        string? region,
        DateOnly todayUtc,
        int filterBudgetMs,
        CancellationToken ct)
    {
        var decisions = new bool[candidates.Count];
        var pending = new List<(int Index, int MovieId)>();

        for (var i = 0; i < candidates.Count; i++)
        {
            var cached = _cache.Get(candidates[i].Id, region);
            if (cached.Hit)
            {
                decisions[i] = DigitalReleaseEvaluator.IsDateOnOrBefore(cached.EarliestDigitalDate, todayUtc);
            }
            else
            {
                pending.Add((i, candidates[i].Id));
            }
        }

        if (pending.Count > 0)
        {
            var budgetMs = Math.Clamp(filterBudgetMs, 500, 15000);
            using var budgetCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            budgetCts.CancelAfter(TimeSpan.FromMilliseconds(budgetMs));

            var tasks = pending.Select(async item =>
            {
                var acquired = false;
                try
                {
                    await _detailSemaphore.WaitAsync(budgetCts.Token).ConfigureAwait(false);
                    acquired = true;

                    var rechecked = _cache.Get(item.MovieId, region);
                    if (rechecked.Hit)
                    {
                        decisions[item.Index] = DigitalReleaseEvaluator.IsDateOnOrBefore(rechecked.EarliestDigitalDate, todayUtc);
                        return;
                    }

                    using var req = new HttpRequestMessage(HttpMethod.Get, $"{seerrUrl}/api/v1/movie/{item.MovieId}");
                    req.Headers.Add("X-Api-Key", seerrKey);
                    req.Headers.Add("X-Api-User", seerrUserId.ToString());
                    req.Headers.Add("Accept", "application/json");

                    using var resp = await CreateClient().SendAsync(req, HttpCompletionOption.ResponseHeadersRead, budgetCts.Token).ConfigureAwait(false);
                    if (resp.StatusCode != HttpStatusCode.OK)
                    {
                        return; // Never cache lookup failure
                    }

                    using var doc = await JsonDocument.ParseAsync(
                        await resp.Content.ReadAsStreamAsync(budgetCts.Token).ConfigureAwait(false),
                        cancellationToken: budgetCts.Token).ConfigureAwait(false);

                    var extracted = DigitalReleaseEvaluator.ExtractEarliestDigitalRelease(doc.RootElement, region);
                    if (!extracted.Valid)
                    {
                        return; // Malformed payload; never cache
                    }

                    _cache.Set(item.MovieId, region, extracted.EarliestDigitalDate, todayUtc);
                    decisions[item.Index] = DigitalReleaseEvaluator.IsDateOnOrBefore(extracted.EarliestDigitalDate, todayUtc);
                }
                catch (OperationCanceledException)
                {
                    // Budget expired or client disconnected: omit unverified item
                }
                catch (Exception ex)
                {
                    _logger.LogDebug(ex, "Movie detail lookup failed for TMDB {MovieId}", item.MovieId);
                }
                finally
                {
                    if (acquired)
                    {
                        _detailSemaphore.Release();
                    }
                }
            });

            await Task.WhenAll(tasks).ConfigureAwait(false);
            ct.ThrowIfCancellationRequested();
        }

        var result = new List<RawMediaCandidate>(candidates.Count);
        for (var i = 0; i < candidates.Count; i++)
        {
            if (decisions[i])
            {
                result.Add(candidates[i]);
            }
        }

        return result;
    }

    public async Task<ItemStatusDto> GetItemStatusAsync(Guid jellyfinUserId, string mediaType, int mediaId, CancellationToken ct)
    {
        if (mediaType is not ("movie" or "tv") || mediaId <= 0)
        {
            throw new DiscoverException(400, "Invalid title.");
        }

        var (seerrUrl, seerrKey, _, _) = RequireConfig();
        var seerrUserId = await ResolveSeerrUserIdAsync(seerrUrl, seerrKey, jellyfinUserId, ct).ConfigureAwait(false);
        var todayUtc = DateOnly.FromDateTime(_utcNow().UtcDateTime);

        using var doc = await SeerrGetJsonAsync(seerrUrl, seerrKey, seerrUserId, $"/api/v1/{mediaType}/{mediaId}", TimeSpan.FromSeconds(6), ct).ConfigureAwait(false);
        var detail = doc.RootElement;

        if (!detail.TryGetProperty("id", out var idEl) || !idEl.TryGetInt32(out var returnedId) || returnedId != mediaId ||
            (detail.TryGetProperty("adult", out var adultEl) && adultEl.ValueKind == JsonValueKind.True))
        {
            throw new DiscoverException(403, "Title unavailable.");
        }

        int? status = null;
        string? libraryId = null;
        if (detail.TryGetProperty("mediaInfo", out var miEl) && miEl.ValueKind == JsonValueKind.Object)
        {
            if (miEl.TryGetProperty("status", out var stEl) && stEl.TryGetInt32(out var stVal))
            {
                if (stVal == 6) throw new DiscoverException(403, "Title unavailable.");
                status = stVal;
            }
            libraryId = ExtractLibraryId(miEl);
        }

        var backdrop = ShelfCatalog.SanitizeImagePath(GetOptionalString(detail, "backdropPath"));
        IReadOnlyList<int>? seasons = mediaType == "tv" ? ExtractRequestableSeasons(detail, todayUtc) : null;

        return new ItemStatusDto(status, libraryId, backdrop, seasons);
    }

    public async Task RequestMovieAsync(Guid jellyfinUserId, int movieId, CancellationToken ct)
    {
        if (movieId <= 0) throw new DiscoverException(400, "Invalid movie ID.");

        var (seerrUrl, seerrKey, region, cfg) = RequireConfig();
        var seerrUserId = await ResolveSeerrUserIdAsync(seerrUrl, seerrKey, jellyfinUserId, ct).ConfigureAwait(false);
        var todayUtc = DateOnly.FromDateTime(_utcNow().UtcDateTime);

        using var doc = await SeerrGetJsonAsync(seerrUrl, seerrKey, seerrUserId, $"/api/v1/movie/{movieId}", TimeSpan.FromSeconds(6), ct).ConfigureAwait(false);
        var detail = doc.RootElement;

        if (!detail.TryGetProperty("id", out var idEl) || !idEl.TryGetInt32(out var returnedId) || returnedId != movieId ||
            (detail.TryGetProperty("adult", out var adultEl) && adultEl.ValueKind == JsonValueKind.True))
        {
            throw new DiscoverException(403, "Title unavailable.");
        }

        if (detail.TryGetProperty("mediaInfo", out var miEl) && miEl.ValueKind == JsonValueKind.Object &&
            miEl.TryGetProperty("status", out var stEl) && stEl.TryGetInt32(out var status))
        {
            if (status == 6) throw new DiscoverException(403, "Title unavailable.");
            if (status is 2 or 3 or 5) throw new DiscoverException(409, "Already requested or available.");
        }

        if (cfg.RequireDigitalRelease)
        {
            var extracted = DigitalReleaseEvaluator.ExtractEarliestDigitalRelease(detail, region);
            if (!extracted.Valid || !DigitalReleaseEvaluator.IsDateOnOrBefore(extracted.EarliestDigitalDate, todayUtc))
            {
                throw new DiscoverException(400, "No digital release found.");
            }
        }

        var payload = JsonSerializer.Serialize(new { mediaType = "movie", mediaId = movieId });
        await SendSingleSeerrRequestAsync(seerrUrl, seerrKey, seerrUserId, payload, ct).ConfigureAwait(false);
    }

    public async Task RequestTvAsync(Guid jellyfinUserId, int tvId, IReadOnlyList<int>? selectedSeasons, CancellationToken ct)
    {
        if (tvId <= 0) throw new DiscoverException(400, "Invalid series ID.");
        if (selectedSeasons is null || selectedSeasons.Count == 0)
        {
            throw new DiscoverException(400, "Select at least one aired season.");
        }

        var (seerrUrl, seerrKey, _, _) = RequireConfig();
        var seerrUserId = await ResolveSeerrUserIdAsync(seerrUrl, seerrKey, jellyfinUserId, ct).ConfigureAwait(false);
        var todayUtc = DateOnly.FromDateTime(_utcNow().UtcDateTime);

        using var doc = await SeerrGetJsonAsync(seerrUrl, seerrKey, seerrUserId, $"/api/v1/tv/{tvId}", TimeSpan.FromSeconds(6), ct).ConfigureAwait(false);
        var detail = doc.RootElement;

        if (!detail.TryGetProperty("id", out var idEl) || !idEl.TryGetInt32(out var returnedId) || returnedId != tvId ||
            (detail.TryGetProperty("adult", out var adultEl) && adultEl.ValueKind == JsonValueKind.True))
        {
            throw new DiscoverException(403, "Title unavailable.");
        }

        if (detail.TryGetProperty("mediaInfo", out var miEl) && miEl.ValueKind == JsonValueKind.Object &&
            miEl.TryGetProperty("status", out var stEl) && stEl.TryGetInt32(out var stVal) && stVal == 6)
        {
            throw new DiscoverException(403, "Title unavailable.");
        }

        if (!DigitalReleaseEvaluator.IsAiredTvShow(GetOptionalString(detail, "firstAirDate"), todayUtc))
        {
            throw new DiscoverException(400, "Series has not premiered.");
        }

        var allowed = ExtractRequestableSeasons(detail, todayUtc).ToHashSet();
        var deduped = selectedSeasons.Distinct().Order().ToArray();
        if (deduped.Any(s => !allowed.Contains(s)))
        {
            throw new DiscoverException(400, "Select aired, unrequested seasons only.");
        }

        var payload = JsonSerializer.Serialize(new { mediaType = "tv", mediaId = tvId, seasons = deduped });
        await SendSingleSeerrRequestAsync(seerrUrl, seerrKey, seerrUserId, payload, ct).ConfigureAwait(false);
    }

    /// <summary>
    /// Forwards a media request to Seerr EXACTLY ONCE — never retries writes.
    /// </summary>
    private async Task SendSingleSeerrRequestAsync(string seerrUrl, string seerrKey, int seerrUserId, string jsonBody, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, $"{seerrUrl}/api/v1/request")
        {
            Content = new StringContent(jsonBody, Encoding.UTF8, "application/json")
        };
        req.Headers.Add("X-Api-Key", seerrKey);
        req.Headers.Add("X-Api-User", seerrUserId.ToString());
        req.Headers.Add("Accept", "application/json");

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(10));

        HttpResponseMessage resp;
        try
        {
            resp = await CreateClient().SendAsync(req, HttpCompletionOption.ResponseHeadersRead, timeoutCts.Token).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new DiscoverException(504, "Request timed out. Check Seerr before retrying.");
        }
        catch (HttpRequestException)
        {
            throw new DiscoverException(502, "Could not reach Seerr. Check Seerr before retrying.");
        }

        using (resp)
        {
            if (!resp.IsSuccessStatusCode)
            {
                var status = (int)resp.StatusCode >= 400 ? (int)resp.StatusCode : 502;
                throw new DiscoverException(status, "Request failed. Check your permissions and requests in Seerr.");
            }
        }
    }

    public async Task<TestConnectionResultDto> TestConnectionAsync(
        string? rawUrl,
        string? rawApiKey,
        IReadOnlyList<(Guid Id, string Name)>? jellyfinUsers,
        CancellationToken ct)
    {
        var checks = new List<DiagnosticCheckDto>();

        if (!TryValidateSeerrUrl(rawUrl, out var seerrUrl))
        {
            checks.Add(new("Seerr Server", "error", "Enter a valid http:// or https:// Seerr URL without query strings or embedded credentials."));
            return new TestConnectionResultDto(false, "Invalid Seerr URL.", null, checks);
        }

        var apiKey = rawApiKey?.Trim() ?? string.Empty;

        try
        {
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(8));

            // 1. Seerr reachable & setup wizard initialized
            using var statusReq = new HttpRequestMessage(HttpMethod.Get, $"{seerrUrl}/api/v1/status");
            using var statusResp = await CreateClient().SendAsync(statusReq, timeoutCts.Token).ConfigureAwait(false);
            if (!statusResp.IsSuccessStatusCode)
            {
                checks.Add(new("Seerr Server", "error", $"Seerr returned HTTP {(int)statusResp.StatusCode} on /api/v1/status."));
                return new TestConnectionResultDto(false, "Could not reach Seerr.", null, checks);
            }

            using var statusDoc = await JsonDocument.ParseAsync(
                await statusResp.Content.ReadAsStreamAsync(timeoutCts.Token).ConfigureAwait(false),
                cancellationToken: timeoutCts.Token).ConfigureAwait(false);
            var version = GetOptionalString(statusDoc.RootElement, "version") ?? "unknown";

            bool? initialized = null;
            using (var pubReq = new HttpRequestMessage(HttpMethod.Get, $"{seerrUrl}/api/v1/settings/public"))
            using (var pubResp = await CreateClient().SendAsync(pubReq, timeoutCts.Token).ConfigureAwait(false))
            {
                if (pubResp.IsSuccessStatusCode)
                {
                    using var pubDoc = await JsonDocument.ParseAsync(
                        await pubResp.Content.ReadAsStreamAsync(timeoutCts.Token).ConfigureAwait(false),
                        cancellationToken: timeoutCts.Token).ConfigureAwait(false);
                    if (pubDoc.RootElement.TryGetProperty("initialized", out var initEl) &&
                        initEl.ValueKind is JsonValueKind.True or JsonValueKind.False)
                    {
                        initialized = initEl.GetBoolean();
                    }
                }
            }

            if (initialized == false)
            {
                checks.Add(new("Seerr Server", "error", $"Reached Seerr {version}, but its initial web setup wizard is not finished yet. Open Seerr in your browser and click Finish Setup first."));
                return new TestConnectionResultDto(false, "Finish Seerr setup first.", version, checks);
            }

            checks.Add(new("Seerr Server", "ok", $"Connected to Seerr {version} (initialized)."));

            // 2. Seerr API key sanity & auth check
            if (string.IsNullOrEmpty(apiKey))
            {
                checks.Add(new("Seerr API Key", "error", "Paste your Seerr API key from Seerr -> Settings -> General -> API Key."));
                return new TestConnectionResultDto(false, "Missing Seerr API key.", version, checks);
            }

            using var usersReq = new HttpRequestMessage(HttpMethod.Get, $"{seerrUrl}/api/v1/user?take=200");
            usersReq.Headers.Add("X-Api-Key", apiKey);
            usersReq.Headers.Add("Accept", "application/json");
            using var usersResp = await CreateClient().SendAsync(usersReq, timeoutCts.Token).ConfigureAwait(false);

            if (!usersResp.IsSuccessStatusCode)
            {
                var looksLikeHex32 = CompactGuidRegex().IsMatch(apiKey);
                var hint = looksLikeHex32
                    ? "That is a 32-character hex key (looks like a Jellyfin, Radarr, or Sonarr key). Seerr's API key is ~68 characters under Seerr -> Settings -> General."
                    : $"Seerr rejected this API key (HTTP {(int)usersResp.StatusCode}). Copy it from Seerr -> Settings -> General -> API Key.";
                checks.Add(new("Seerr API Key", "error", hint));
                return new TestConnectionResultDto(false, "Seerr API key rejected.", version, checks);
            }

            checks.Add(new("Seerr API Key", "ok", "API key accepted by Seerr."));

            // 3. Jellyfin user mapping check
            using var usersDoc = await JsonDocument.ParseAsync(
                await usersResp.Content.ReadAsStreamAsync(timeoutCts.Token).ConfigureAwait(false),
                cancellationToken: timeoutCts.Token).ConfigureAwait(false);

            var importedGuids = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            if (usersDoc.RootElement.TryGetProperty("results", out var resultsEl) && resultsEl.ValueKind == JsonValueKind.Array)
            {
                foreach (var u in resultsEl.EnumerateArray())
                {
                    var jfId = GetOptionalString(u, "jellyfinUserId");
                    if (!string.IsNullOrWhiteSpace(jfId))
                    {
                        importedGuids.Add(jfId.Replace("-", "", StringComparison.Ordinal));
                    }
                }
            }

            if (jellyfinUsers is not null && jellyfinUsers.Count > 0)
            {
                var missing = jellyfinUsers
                    .Where(u => !importedGuids.Contains(u.Id.ToString("N")))
                    .Select(u => u.Name)
                    .ToList();

                if (missing.Count == 0)
                {
                    checks.Add(new("Jellyfin Accounts", "ok", $"All {jellyfinUsers.Count} Jellyfin account(s) are imported in Seerr."));
                }
                else
                {
                    var importedCount = jellyfinUsers.Count - missing.Count;
                    checks.Add(new("Jellyfin Accounts", "warn",
                        $"{importedCount}/{jellyfinUsers.Count} accounts mapped. Not yet imported in Seerr: {string.Join(", ", missing)} (import them in Seerr -> Users -> Import Jellyfin Users)."));
                }
            }
            else
            {
                checks.Add(new("Jellyfin Accounts", importedGuids.Count > 0 ? "ok" : "warn",
                    $"{importedGuids.Count} Jellyfin account(s) found in Seerr."));
            }

            // 4. Radarr & Sonarr check inside Seerr
            var radarrCount = await CountSeerrServiceArrayAsync(seerrUrl, apiKey, "/api/v1/settings/radarr", timeoutCts.Token).ConfigureAwait(false);
            var sonarrCount = await CountSeerrServiceArrayAsync(seerrUrl, apiKey, "/api/v1/settings/sonarr", timeoutCts.Token).ConfigureAwait(false);

            if (radarrCount > 0 && sonarrCount > 0)
            {
                checks.Add(new("Radarr & Sonarr", "ok", $"Configured in Seerr (Radarr: {radarrCount}, Sonarr: {sonarrCount})."));
            }
            else if (radarrCount == 0 && sonarrCount == 0)
            {
                checks.Add(new("Radarr & Sonarr", "warn", "Neither Radarr nor Sonarr is configured in Seerr yet (Settings -> Services). Browsing works, but requests won't download."));
            }
            else
            {
                var missingSvc = radarrCount == 0 ? "Radarr (movies)" : "Sonarr (TV)";
                checks.Add(new("Radarr & Sonarr", "warn", $"Missing {missingSvc} in Seerr -> Settings -> Services."));
            }

            var hasWarnings = checks.Any(c => c.Status == "warn");
            return new TestConnectionResultDto(
                true,
                hasWarnings ? $"Connected to Seerr {version} with notes below." : $"All checks passed (Seerr {version}).",
                version,
                checks);
        }
        catch (Exception ex)
        {
            checks.Add(new("Seerr Server", "error", $"Connection failed: {ex.Message}"));
            return new TestConnectionResultDto(false, "Connection failed.", null, checks);
        }
    }

    private async Task<int> CountSeerrServiceArrayAsync(string seerrUrl, string apiKey, string path, CancellationToken ct)
    {
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, $"{seerrUrl}{path}");
            req.Headers.Add("X-Api-Key", apiKey);
            req.Headers.Add("Accept", "application/json");
            using var resp = await CreateClient().SendAsync(req, ct).ConfigureAwait(false);
            if (!resp.IsSuccessStatusCode) return 0;
            using var doc = await JsonDocument.ParseAsync(await resp.Content.ReadAsStreamAsync(ct).ConfigureAwait(false), cancellationToken: ct).ConfigureAwait(false);
            return doc.RootElement.ValueKind == JsonValueKind.Array ? doc.RootElement.GetArrayLength() : 0;
        }
        catch
        {
            return 0;
        }
    }

    private static IReadOnlyList<int> ExtractRequestableSeasons(JsonElement detail, DateOnly todayUtc)
    {
        if (!detail.TryGetProperty("seasons", out var seasonsEl) || seasonsEl.ValueKind != JsonValueKind.Array)
        {
            return [];
        }

        var knownBlocked = new HashSet<int>();
        if (detail.TryGetProperty("mediaInfo", out var miEl) && miEl.ValueKind == JsonValueKind.Object &&
            miEl.TryGetProperty("seasons", out var knownEl) && knownEl.ValueKind == JsonValueKind.Array)
        {
            foreach (var ks in knownEl.EnumerateArray())
            {
                if (ks.ValueKind == JsonValueKind.Object &&
                    ks.TryGetProperty("seasonNumber", out var snEl) && snEl.TryGetInt32(out var sn) &&
                    ks.TryGetProperty("status", out var stEl) && stEl.TryGetInt32(out var st) &&
                    st is 2 or 3 or 5)
                {
                    knownBlocked.Add(sn);
                }
            }
        }

        var result = new List<int>();
        foreach (var s in seasonsEl.EnumerateArray())
        {
            if (s.ValueKind != JsonValueKind.Object) continue;
            if (!s.TryGetProperty("seasonNumber", out var snEl) || !snEl.TryGetInt32(out var sn) || sn <= 0) continue;
            if (knownBlocked.Contains(sn)) continue;
            if (!DigitalReleaseEvaluator.IsAiredTvShow(GetOptionalString(s, "airDate"), todayUtc)) continue;
            result.Add(sn);
        }

        result.Sort();
        return result;
    }

    private static string? ExtractLibraryId(JsonElement mediaInfo)
    {
        var raw = GetOptionalString(mediaInfo, "jellyfinMediaId") ?? GetOptionalString(mediaInfo, "jellyfinMediaId4k");
        return raw is not null && CompactGuidRegex().IsMatch(raw) ? raw : null;
    }

    private static string? GetOptionalString(JsonElement el, string prop)
        => el.TryGetProperty(prop, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    private sealed record RawMediaCandidate(
        int Id,
        string Type,
        string Title,
        string Overview,
        double VoteAverage,
        int VoteCount,
        string Year,
        string? Poster,
        string? Backdrop,
        int? Status,
        string? LibraryId);
}
