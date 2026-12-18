using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.Discover.Services;

public sealed record ShelfQuerySpec(
    string SortBy,
    int MinVotes,
    double MinRating,
    int? MaxVotes = null,
    int? Genre = null,
    bool DropMusic = false);

public sealed record ShelfDefinition(string Id, string Label, ShelfQuerySpec? Movie, ShelfQuerySpec? Tv);

public sealed record CuratedItemDto(
    [property: JsonPropertyName("id")] int Id,
    [property: JsonPropertyName("type")] string Type,
    [property: JsonPropertyName("title")] string Title,
    [property: JsonPropertyName("year")] string Year,
    [property: JsonPropertyName("rating")] double Rating,
    [property: JsonPropertyName("poster")] string? Poster,
    [property: JsonPropertyName("backdrop")] string? Backdrop,
    [property: JsonPropertyName("overview")] string Overview);

public sealed record CuratedShelfDto(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("title")] string Title,
    [property: JsonPropertyName("items")] IReadOnlyList<CuratedItemDto> Items);

/// <summary>
/// Calibrated anti-slop shelf definitions, Bayesian scoring, and optional local curated JSON loader.
/// </summary>
public static partial class ShelfCatalog
{
    private static readonly int[] ExcludedTvGenres = [10763, 10764, 10766, 10767]; // News, Reality, Soap, Talk

    [GeneratedRegex(@"^/[\w.-]+$")]
    private static partial Regex SafeImagePathRegex();

    public static readonly IReadOnlyDictionary<string, ShelfDefinition> Shelves = new Dictionary<string, ShelfDefinition>(StringComparer.Ordinal)
    {
        ["acclaimed"] = new("acclaimed", "Top Rated",
            new("vote_average.desc", 1200, 7.4),
            new("vote_average.desc", 500, 7.8)),
        ["gems"] = new("gems", "Hidden Gems",
            new("popularity.desc", 120, 7.3, MaxVotes: 1500, DropMusic: true),
            new("popularity.desc", 80, 7.6, MaxVotes: 900)),
        ["recent"] = new("recent", "New Releases",
            new("popularity.desc", 100, 6.9),
            new("popularity.desc", 60, 7.3)),
        ["classics"] = new("classics", "Classics",
            new("vote_average.desc", 800, 7.5),
            new("vote_average.desc", 300, 7.7)),
        ["scifi"] = new("scifi", "Sci-Fi",
            new("vote_average.desc", 400, 7.0, Genre: 878),
            new("vote_average.desc", 200, 7.5, Genre: 10765)),
        ["thriller"] = new("thriller", "Thrillers",
            new("vote_average.desc", 400, 7.0, Genre: 53),
            null),
        ["crime"] = new("crime", "Crime",
            new("vote_average.desc", 400, 7.2, Genre: 80),
            new("vote_average.desc", 200, 7.6, Genre: 80)),
        ["mystery"] = new("mystery", "Mystery",
            new("vote_average.desc", 300, 7.0, Genre: 9648),
            new("vote_average.desc", 150, 7.5, Genre: 9648)),
        ["horror"] = new("horror", "Horror",
            new("vote_average.desc", 350, 6.7, Genre: 27),
            null),
        ["drama"] = new("drama", "Drama",
            new("vote_average.desc", 500, 7.3, Genre: 18),
            new("vote_average.desc", 250, 7.6, Genre: 18)),
        ["comedy"] = new("comedy", "Comedy",
            new("vote_average.desc", 500, 7.1, Genre: 35),
            new("vote_average.desc", 250, 7.6, Genre: 35)),
        ["animation"] = new("animation", "Animation",
            new("vote_average.desc", 350, 7.3, Genre: 16),
            new("vote_average.desc", 200, 7.8, Genre: 16)),
        ["documentary"] = new("documentary", "Documentaries",
            new("vote_average.desc", 120, 7.3, Genre: 99),
            new("vote_average.desc", 60, 7.5, Genre: 99))
    };

    public static string? SanitizeImagePath(string? raw)
        => raw is not null && SafeImagePathRegex().IsMatch(raw) ? raw : null;

    public static bool IsExcludedTvGenre(int genreId) => Array.IndexOf(ExcludedTvGenres, genreId) >= 0;

    /// <summary>
    /// Bayesian weighted rating with prior of 400 votes at 6.8 to keep low-vote outliers from dominating.
    /// </summary>
    public static double BayesianScore(double voteAverage, int voteCount)
        => (voteAverage * voteCount + 400.0 * 6.8) / (voteCount + 400.0);

    public static string BuildSeerrDiscoverPath(string mediaType, string shelfId, int page, DateOnly todayUtc)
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
            $"voteCountGte={spec.MinVotes}",
            $"voteAverageGte={spec.MinRating.ToString(CultureInfo.InvariantCulture)}"
        };

        if (shelfId == "classics")
        {
            queryParts.Add($"{dateKey}Lte={todayUtc.Year - 20}-12-31");
        }
        else
        {
            queryParts.Add($"{dateKey}Lte={todayStr}");
        }

        if (shelfId == "recent")
        {
            var start = todayUtc.AddMonths(-18);
            queryParts.Add($"{dateKey}Gte={start.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}");
        }

        if (spec.MaxVotes.HasValue)
        {
            queryParts.Add($"voteCountLte={spec.MaxVotes.Value}");
        }

        if (spec.Genre.HasValue)
        {
            queryParts.Add($"genre={spec.Genre.Value}");
        }

        return $"/api/v1/discover/{(isMovie ? "movies" : "tv")}?{string.Join("&", queryParts)}";
    }

    public static IReadOnlyList<CuratedShelfDto> LoadCuratedShelves(string? filePath)
    {
        if (string.IsNullOrWhiteSpace(filePath) || !File.Exists(filePath))
        {
            return [];
        }

        try
        {
            using var doc = JsonDocument.Parse(File.ReadAllText(filePath));
            if (doc.RootElement.ValueKind != JsonValueKind.Object ||
                !doc.RootElement.TryGetProperty("shelves", out var shelvesEl) ||
                shelvesEl.ValueKind != JsonValueKind.Array)
            {
                return [];
            }

            var output = new List<CuratedShelfDto>();
            foreach (var shelfEl in shelvesEl.EnumerateArray())
            {
                if (shelfEl.ValueKind != JsonValueKind.Object ||
                    !shelfEl.TryGetProperty("title", out var titleEl) ||
                    titleEl.ValueKind != JsonValueKind.String ||
                    !shelfEl.TryGetProperty("items", out var itemsEl) ||
                    itemsEl.ValueKind != JsonValueKind.Array)
                {
                    continue;
                }

                var items = new List<CuratedItemDto>();
                foreach (var it in itemsEl.EnumerateArray())
                {
                    if (it.ValueKind != JsonValueKind.Object ||
                        !it.TryGetProperty("id", out var idEl) || !idEl.TryGetInt32(out var id) || id <= 0 ||
                        !it.TryGetProperty("mediaType", out var mtEl) || mtEl.ValueKind != JsonValueKind.String)
                    {
                        continue;
                    }

                    var mediaType = mtEl.GetString()!;
                    if (mediaType is not ("movie" or "tv"))
                    {
                        continue;
                    }

                    var title = it.TryGetProperty("title", out var tEl) && tEl.ValueKind == JsonValueKind.String
                        ? tEl.GetString()!
                        : string.Empty;
                    if (string.IsNullOrWhiteSpace(title))
                    {
                        continue;
                    }

                    var year = it.TryGetProperty("year", out var yEl) && yEl.ValueKind == JsonValueKind.String
                        ? yEl.GetString()![..Math.Min(4, yEl.GetString()!.Length)]
                        : string.Empty;
                    var rating = it.TryGetProperty("voteAverage", out var rEl) && rEl.TryGetDouble(out var rVal)
                        ? rVal
                        : 0.0;
                    var poster = it.TryGetProperty("posterPath", out var pEl) && pEl.ValueKind == JsonValueKind.String
                        ? SanitizeImagePath(pEl.GetString())
                        : null;
                    var backdrop = it.TryGetProperty("backdropPath", out var bEl) && bEl.ValueKind == JsonValueKind.String
                        ? SanitizeImagePath(bEl.GetString())
                        : null;
                    var overview = it.TryGetProperty("overview", out var oEl) && oEl.ValueKind == JsonValueKind.String
                        ? oEl.GetString()!
                        : string.Empty;

                    items.Add(new CuratedItemDto(id, mediaType, title, year, rating, poster, backdrop, overview));
                }

                if (items.Count > 0)
                {
                    var shelfId = shelfEl.TryGetProperty("id", out var sidEl) && sidEl.ValueKind == JsonValueKind.String
                        ? sidEl.GetString()!
                        : titleEl.GetString()!;
                    output.Add(new CuratedShelfDto(shelfId, titleEl.GetString()!, items));
                }
            }

            return output;
        }
        catch
        {
            return [];
        }
    }
}
