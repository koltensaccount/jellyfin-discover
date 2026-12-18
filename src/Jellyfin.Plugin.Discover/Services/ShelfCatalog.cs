using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text.RegularExpressions;
using Jellyfin.Plugin.Discover.Configuration;

namespace Jellyfin.Plugin.Discover.Services;

public sealed record ShelfQuerySpec(
    string SortBy,
    int BaselineMinVotes,
    int? MaxVotes = null,
    int? Genre = null,
    bool DropMusic = false);

public sealed record ShelfDefinition(string Id, string Label, ShelfQuerySpec? Movie, ShelfQuerySpec? Tv);

/// <summary>
/// Generalized shelf definitions with opt-in, user-configurable rating and vote floors.
/// </summary>
public static partial class ShelfCatalog
{
    private static readonly int[] ExcludedTvGenres = [10763, 10764, 10766, 10767]; // News, Reality, Soap, Talk

    [GeneratedRegex(@"^/[\w.-]+$")]
    private static partial Regex SafeImagePathRegex();

    public static readonly IReadOnlyDictionary<string, ShelfDefinition> Shelves = new Dictionary<string, ShelfDefinition>(StringComparer.Ordinal)
    {
        ["recommended"] = new("recommended", "Recommended",
            new("popularity.desc", 0),
            new("popularity.desc", 0)),
        ["trending"] = new("trending", "Trending",
            new("popularity.desc", 0),
            new("popularity.desc", 0)),
        ["recent"] = new("recent", "New Releases",
            new("popularity.desc", 0),
            new("popularity.desc", 0)),
        ["acclaimed"] = new("acclaimed", "Top Rated",
            new("vote_average.desc", 200),
            new("vote_average.desc", 100)),
        ["gems"] = new("gems", "Hidden Gems",
            new("popularity.desc", 25, MaxVotes: 1500, DropMusic: true),
            new("popularity.desc", 25, MaxVotes: 900)),
        ["classics"] = new("classics", "Classics",
            new("vote_average.desc", 200),
            new("vote_average.desc", 100)),
        ["scifi"] = new("scifi", "Sci-Fi",
            new("popularity.desc", 0, Genre: 878),
            new("popularity.desc", 0, Genre: 10765)),
        ["thriller"] = new("thriller", "Thrillers",
            new("popularity.desc", 0, Genre: 53),
            null),
        ["crime"] = new("crime", "Crime",
            new("popularity.desc", 0, Genre: 80),
            new("popularity.desc", 0, Genre: 80)),
        ["mystery"] = new("mystery", "Mystery",
            new("popularity.desc", 0, Genre: 9648),
            new("popularity.desc", 0, Genre: 9648)),
        ["horror"] = new("horror", "Horror",
            new("popularity.desc", 0, Genre: 27),
            null),
        ["drama"] = new("drama", "Drama",
            new("popularity.desc", 0, Genre: 18),
            new("popularity.desc", 0, Genre: 18)),
        ["comedy"] = new("comedy", "Comedy",
            new("popularity.desc", 0, Genre: 35),
            new("popularity.desc", 0, Genre: 35)),
        ["animation"] = new("animation", "Animation",
            new("popularity.desc", 0, Genre: 16),
            new("popularity.desc", 0, Genre: 16)),
        ["documentary"] = new("documentary", "Documentaries",
            new("popularity.desc", 0, Genre: 99),
            new("popularity.desc", 0, Genre: 99))
    };

    public static string? SanitizeImagePath(string? raw)
        => raw is not null && SafeImagePathRegex().IsMatch(raw) ? raw : null;

    public static bool IsExcludedTvGenre(int genreId) => Array.IndexOf(ExcludedTvGenres, genreId) >= 0;

    /// <summary>
    /// Bayesian weighted rating with prior of 400 votes at 6.8 to keep low-vote outliers from dominating Top Rated / Classics.
    /// </summary>
    public static double BayesianScore(double voteAverage, int voteCount)
        => (voteAverage * voteCount + 400.0 * 6.8) / (voteCount + 400.0);

    public static string BuildSeerrDiscoverPath(
        string mediaType,
        string shelfId,
        int page,
        DateOnly todayUtc,
        PluginConfiguration? cfg = null)
    {
        var def = Shelves[shelfId];
        var isMovie = mediaType == "movie";
        var spec = isMovie ? def.Movie! : def.Tv!;
        var dateKey = isMovie ? "primaryReleaseDate" : "firstAirDate";
        var todayStr = todayUtc.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

        var queryParts = new List<string>
        {
            $"page={page}",
            $"sortBy={Uri.EscapeDataString(spec.SortBy)}",
            $"{dateKey}Lte={todayStr}"
        };

        if (shelfId == "recent")
        {
            var cutoff = todayUtc.AddDays(-180).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            queryParts.Add($"{dateKey}Gte={cutoff}");
        }
        else if (shelfId == "classics")
        {
            var cutoff = new DateOnly(2009, 12, 31).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            queryParts.Add($"{dateKey}Lte={cutoff}");
        }

        var useFilter = cfg?.EnableRatingFilter == true;
        var minVotes = spec.BaselineMinVotes;
        if (useFilter && cfg is not null)
        {
            var configuredMinVotes = Math.Max(0, cfg.MinVoteCount);
            minVotes = Math.Max(minVotes, configuredMinVotes);
            var minRating = Math.Clamp(cfg.MinRating, 0.0, 10.0);
            if (minRating > 0)
            {
                queryParts.Add($"voteAverageGte={minRating.ToString("0.0", CultureInfo.InvariantCulture)}");
            }
        }

        if (minVotes > 0)
        {
            queryParts.Add($"voteCountGte={minVotes}");
        }

        if (spec.MaxVotes.HasValue)
        {
            var maxVotes = Math.Max(spec.MaxVotes.Value, minVotes);
            queryParts.Add($"voteCountLte={maxVotes}");
        }

        if (spec.Genre.HasValue)
        {
            queryParts.Add($"genre={spec.Genre.Value}");
        }

        return $"/api/v1/discover/{(isMovie ? "movies" : "tv")}?{string.Join("&", queryParts)}";
    }
}
