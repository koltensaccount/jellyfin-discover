using System;
using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.Discover.Services;

public readonly record struct DigitalReleaseExtraction(bool Valid, DateOnly? EarliestDigitalDate);

/// <summary>
/// Strict Gregorian calendar date parsing and TMDB type === 4 (Digital) release verification.
/// </summary>
public static partial class DigitalReleaseEvaluator
{
    [GeneratedRegex(@"^(\d{4}-\d{2}-\d{2})(?:$|[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)$")]
    private static partial Regex IsoDatePrefixRegex();

    /// <summary>
    /// Parses a validated Gregorian calendar YYYY-MM-DD prefix. Rejects impossible dates like 2026-02-30.
    /// </summary>
    public static DateOnly? ParseCalendarDate(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        var match = IsoDatePrefixRegex().Match(raw.Trim());
        if (!match.Success)
        {
            return null;
        }

        return DateOnly.TryParseExact(
            match.Groups[1].Value,
            "yyyy-MM-dd",
            CultureInfo.InvariantCulture,
            DateTimeStyles.None,
            out var date)
            ? date
            : null;
    }

    /// <summary>
    /// Extracts the earliest validated TMDB digital release date (strict numeric type === 4)
    /// from a Seerr GET /api/v1/movie/{id} payload.
    /// </summary>
    public static DigitalReleaseExtraction ExtractEarliestDigitalRelease(JsonElement moviePayload, string? region)
    {
        if (moviePayload.ValueKind != JsonValueKind.Object ||
            !moviePayload.TryGetProperty("releases", out var releasesEl) ||
            releasesEl.ValueKind != JsonValueKind.Object ||
            !releasesEl.TryGetProperty("results", out var resultsEl) ||
            resultsEl.ValueKind != JsonValueKind.Array)
        {
            return new DigitalReleaseExtraction(false, null);
        }

        DateOnly? earliest = null;

        foreach (var country in resultsEl.EnumerateArray())
        {
            if (country.ValueKind != JsonValueKind.Object)
            {
                continue;
            }

            if (region is not null)
            {
                if (!country.TryGetProperty("iso_3166_1", out var isoEl) ||
                    isoEl.ValueKind != JsonValueKind.String ||
                    !string.Equals(isoEl.GetString(), region, StringComparison.Ordinal))
                {
                    continue;
                }
            }

            if (!country.TryGetProperty("release_dates", out var datesEl) ||
                datesEl.ValueKind != JsonValueKind.Array)
            {
                continue;
            }

            foreach (var entry in datesEl.EnumerateArray())
            {
                if (entry.ValueKind != JsonValueKind.Object)
                {
                    continue;
                }

                // Strict numeric type === 4 (TMDB Digital release only)
                if (!entry.TryGetProperty("type", out var typeEl) ||
                    typeEl.ValueKind != JsonValueKind.Number ||
                    !typeEl.TryGetInt32(out var releaseType) ||
                    releaseType != 4)
                {
                    continue;
                }

                if (!entry.TryGetProperty("release_date", out var dateEl) ||
                    dateEl.ValueKind != JsonValueKind.String)
                {
                    continue;
                }

                var parsed = ParseCalendarDate(dateEl.GetString());
                if (parsed is null)
                {
                    continue;
                }

                if (earliest is null || parsed.Value < earliest.Value)
                {
                    earliest = parsed.Value;
                }
            }
        }

        return new DigitalReleaseExtraction(true, earliest);
    }

    public static bool IsDateOnOrBefore(DateOnly? date, DateOnly todayUtc)
        => date is not null && date.Value <= todayUtc;

    public static bool IsAiredTvShow(string? firstAirDate, DateOnly todayUtc)
        => IsDateOnOrBefore(ParseCalendarDate(firstAirDate), todayUtc);

    public static string? NormalizeRegion(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        var upper = raw.Trim().ToUpperInvariant();
        if (upper == "ANY")
        {
            return null;
        }

        return upper.Length == 2 && char.IsAsciiLetterUpper(upper[0]) && char.IsAsciiLetterUpper(upper[1])
            ? upper
            : null;
    }
}
