using MediaBrowser.Model.Plugins;

namespace Jellyfin.Plugin.Discover.Configuration;

/// <summary>
/// Persisted plugin configuration stored natively by Jellyfin.
/// </summary>
public class PluginConfiguration : BasePluginConfiguration
{
    /// <summary>
    /// Internal Seerr base URL reachable from the Jellyfin server (e.g. http://127.0.0.1:5055 or http://seerr:5055).
    /// </summary>
    public string SeerrUrl { get; set; } = string.Empty;

    /// <summary>
    /// Seerr API key (stored server-side only; never sent to browsers).
    /// </summary>
    public string SeerrApiKey { get; set; } = string.Empty;

    /// <summary>
    /// Optional 2-letter ISO 3166-1 country code (e.g. US, GB) or ANY for worldwide digital releases.
    /// </summary>
    public string ReleaseRegion { get; set; } = "ANY";

    /// <summary>
    /// When true (default), movies require a documented TMDB digital release (type === 4) on or before today (UTC).
    /// </summary>
    public bool RequireDigitalRelease { get; set; } = true;

    /// <summary>
    /// When true, applies Minimum Rating and Minimum Vote Count floors across Discover shelves.
    /// Off by default so shelves return standard TMDB/Seerr results unless opted in.
    /// </summary>
    public bool EnableRatingFilter { get; set; } = false;

    /// <summary>
    /// Minimum TMDB rating (0.0 to 10.0) used when EnableRatingFilter is true.
    /// </summary>
    public double MinRating { get; set; } = 7.0;

    /// <summary>
    /// Minimum TMDB vote count used when EnableRatingFilter is true.
    /// </summary>
    public int MinVoteCount { get; set; } = 200;

    /// <summary>
    /// Maximum concurrent detail lookups to Seerr across the entire server.
    /// </summary>
    public int MaxDetailConcurrency { get; set; } = 4;

    /// <summary>
    /// Per-shelf digital-release verification deadline in milliseconds.
    /// </summary>
    public int FilterBudgetMs { get; set; } = 2500;

    /// <summary>
    /// Kill-switch to disable automatic index.html script injection middleware.
    /// </summary>
    public bool DisableScriptInjectionMiddleware { get; set; } = false;
}
