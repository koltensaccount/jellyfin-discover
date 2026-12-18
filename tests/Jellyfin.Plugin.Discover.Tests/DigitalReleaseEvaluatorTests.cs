using System;
using System.Text.Json;
using Jellyfin.Plugin.Discover.Services;
using Xunit;

namespace Jellyfin.Plugin.Discover.Tests;

public class DigitalReleaseEvaluatorTests
{
    private static readonly DateOnly Today = new(2026, 12, 17);

    [Fact]
    public void ParseCalendarDate_ValidatesGregorianDatesStrictly()
    {
        Assert.Equal(new DateOnly(2026, 12, 17), DigitalReleaseEvaluator.ParseCalendarDate("2026-12-17"));
        Assert.Equal(new DateOnly(2026, 12, 17), DigitalReleaseEvaluator.ParseCalendarDate("2026-12-17T00:00:00.000Z"));
        Assert.Equal(new DateOnly(2024, 2, 29), DigitalReleaseEvaluator.ParseCalendarDate("2024-02-29"));

        Assert.Null(DigitalReleaseEvaluator.ParseCalendarDate("2025-02-29"));
        Assert.Null(DigitalReleaseEvaluator.ParseCalendarDate("2026-02-30"));
        Assert.Null(DigitalReleaseEvaluator.ParseCalendarDate("2026-13-01"));
        Assert.Null(DigitalReleaseEvaluator.ParseCalendarDate("2026-12-17garbage"));
        Assert.Null(DigitalReleaseEvaluator.ParseCalendarDate(""));
        Assert.Null(DigitalReleaseEvaluator.ParseCalendarDate(null));
    }

    [Fact]
    public void ExtractEarliestDigitalRelease_EnforcesStrictNumericType4()
    {
        using var yesterdayDoc = JsonDocument.Parse("""
            {"id":1,"releases":{"results":[{"iso_3166_1":"US","release_dates":[
              {"type":3,"release_date":"2026-10-01T00:00:00.000Z"},
              {"type":4,"release_date":"2026-12-16T00:00:00.000Z"}
            ]}]}}
            """);
        var r1 = DigitalReleaseEvaluator.ExtractEarliestDigitalRelease(yesterdayDoc.RootElement, null);
        Assert.True(r1.Valid);
        Assert.Equal(new DateOnly(2026, 12, 16), r1.EarliestDigitalDate);
        Assert.True(DigitalReleaseEvaluator.IsDateOnOrBefore(r1.EarliestDigitalDate, Today));

        using var tomorrowDoc = JsonDocument.Parse("""
            {"id":2,"releases":{"results":[{"iso_3166_1":"US","release_dates":[
              {"type":4,"release_date":"2026-12-18T00:00:00.000Z"}
            ]}]}}
            """);
        var r2 = DigitalReleaseEvaluator.ExtractEarliestDigitalRelease(tomorrowDoc.RootElement, null);
        Assert.True(r2.Valid);
        Assert.False(DigitalReleaseEvaluator.IsDateOnOrBefore(r2.EarliestDigitalDate, Today));

        // Physical (5), theatrical (3), TV (6), and string "4" must all be rejected
        using var nonDigitalDoc = JsonDocument.Parse("""
            {"id":3,"releases":{"results":[{"iso_3166_1":"US","release_dates":[
              {"type":3,"release_date":"1995-05-10T00:00:00.000Z"},
              {"type":5,"release_date":"2026-11-01T00:00:00.000Z"},
              {"type":6,"release_date":"2026-11-10T00:00:00.000Z"},
              {"type":"4","release_date":"2026-11-15T00:00:00.000Z"}
            ]}]}}
            """);
        var r3 = DigitalReleaseEvaluator.ExtractEarliestDigitalRelease(nonDigitalDoc.RootElement, null);
        Assert.True(r3.Valid);
        Assert.Null(r3.EarliestDigitalDate);

        // Malformed payload (missing releases) -> Valid=false (must never be cached)
        using var badDoc = JsonDocument.Parse("""{"id":4}""");
        var r4 = DigitalReleaseEvaluator.ExtractEarliestDigitalRelease(badDoc.RootElement, null);
        Assert.False(r4.Valid);
    }

    [Fact]
    public void ExtractEarliestDigitalRelease_EnforcesExactCountryMatchWithNoFallback()
    {
        using var gbOnlyDoc = JsonDocument.Parse("""
            {"id":99,"releases":{"results":[
              {"iso_3166_1":"GB","release_dates":[{"type":4,"release_date":"2026-11-01"}]},
              {"iso_3166_1":"US","release_dates":[{"type":3,"release_date":"2026-10-15"}]}
            ]}}
            """);

        var world = DigitalReleaseEvaluator.ExtractEarliestDigitalRelease(gbOnlyDoc.RootElement, null);
        Assert.Equal(new DateOnly(2026, 11, 1), world.EarliestDigitalDate);

        var us = DigitalReleaseEvaluator.ExtractEarliestDigitalRelease(gbOnlyDoc.RootElement, "US");
        Assert.True(us.Valid);
        Assert.Null(us.EarliestDigitalDate);

        var gb = DigitalReleaseEvaluator.ExtractEarliestDigitalRelease(gbOnlyDoc.RootElement, "GB");
        Assert.Equal(new DateOnly(2026, 11, 1), gb.EarliestDigitalDate);
    }

    [Fact]
    public void Cache_HandlesMidnightRolloverAndBoundedLruEviction()
    {
        var clock = new DateTimeOffset(2026, 12, 17, 23, 55, 0, TimeSpan.Zero);
        var cache = new ReleaseMetadataCache(2, TimeSpan.FromHours(24), TimeSpan.FromHours(1), () => clock);

        cache.Set(100, null, new DateOnly(2026, 12, 18), DateOnly.FromDateTime(clock.UtcDateTime));
        var before = cache.Get(100, null);
        Assert.True(before.Hit);
        Assert.False(DigitalReleaseEvaluator.IsDateOnOrBefore(before.EarliestDigitalDate, DateOnly.FromDateTime(clock.UtcDateTime)));

        // 10 minutes later: past UTC midnight, still cached -> immediately eligible on read!
        clock = new DateTimeOffset(2026, 12, 18, 0, 5, 0, TimeSpan.Zero);
        var after = cache.Get(100, null);
        Assert.True(after.Hit);
        Assert.True(DigitalReleaseEvaluator.IsDateOnOrBefore(after.EarliestDigitalDate, DateOnly.FromDateTime(clock.UtcDateTime)));

        // Eviction
        cache.Set(200, "US", new DateOnly(2026, 12, 1), DateOnly.FromDateTime(clock.UtcDateTime));
        cache.Set(201, "US", new DateOnly(2026, 12, 2), DateOnly.FromDateTime(clock.UtcDateTime));
        Assert.Equal(2, cache.Count);
        Assert.False(cache.Get(100, null).Hit);
    }

    [Fact]
    public void StartupFilter_ExtractsBaseUrlPrefixesCorrectly()
    {
        Assert.True(ScriptInjectionStartupFilter.TryExtractBasePrefix("/web", out var p1));
        Assert.Equal("", p1);
        Assert.True(ScriptInjectionStartupFilter.TryExtractBasePrefix("/web/", out var p2));
        Assert.Equal("", p2);
        Assert.True(ScriptInjectionStartupFilter.TryExtractBasePrefix("/web/index.html", out var p3));
        Assert.Equal("", p3);
        Assert.True(ScriptInjectionStartupFilter.TryExtractBasePrefix("/jellyfin/web/index.html", out var p4));
        Assert.Equal("/jellyfin", p4);

        Assert.False(ScriptInjectionStartupFilter.TryExtractBasePrefix("/Discover/client.js", out _));
        Assert.False(ScriptInjectionStartupFilter.TryExtractBasePrefix("/api/v1/status", out _));
    }
}
