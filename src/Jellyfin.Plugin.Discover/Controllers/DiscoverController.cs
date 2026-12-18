using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text.Json.Serialization;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.Discover.Services;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.Discover.Controllers;

public sealed record TvRequestBody(
    [property: JsonPropertyName("seasons")] IReadOnlyList<int>? Seasons);

public sealed record TestConnectionBody(
    [property: JsonPropertyName("seerrUrl")] string? SeerrUrl,
    [property: JsonPropertyName("seerrApiKey")] string? SeerrApiKey);

/// <summary>
/// Same-origin ASP.NET Core endpoints served directly by Jellyfin under /Discover/*.
/// Uses Jellyfin's native authentication and never exposes Seerr credentials to clients.
/// </summary>
[ApiController]
[Route("Discover")]
public sealed class DiscoverController : ControllerBase
{
    private static readonly byte[] ClientScriptBytes = LoadEmbeddedResource("Jellyfin.Plugin.Discover.Web.client.js");

    private readonly SeerrDiscoverService _discoverService;
    private readonly IUserManager _userManager;

    public DiscoverController(SeerrDiscoverService discoverService, IUserManager userManager)
    {
        _discoverService = discoverService;
        _userManager = userManager;
    }

    [HttpGet("client.js")]
    [AllowAnonymous]
    public IActionResult GetClientScript()
    {
        Response.Headers.CacheControl = "no-cache";
        return File(ClientScriptBytes, "text/javascript; charset=utf-8");
    }

    [HttpGet("public-config")]
    [Authorize]
    public IActionResult GetPublicConfig()
    {
        var cfg = Plugin.Instance?.Configuration;
        var configured = cfg is not null &&
                         SeerrDiscoverService.TryValidateSeerrUrl(cfg.SeerrUrl, out _) &&
                         !string.IsNullOrWhiteSpace(cfg.SeerrApiKey);
        return Ok(new
        {
            configured,
            hideFavoritesLink = cfg?.HideFavoritesLink ?? false
        });
    }

    [HttpGet("curated")]
    [Authorize]
    public IActionResult GetCurated()
    {
        if (!TryGetAuthenticatedUserId(out _))
        {
            return Unauthorized(new { message = "Sign in to Jellyfin." });
        }

        var shelves = ShelfCatalog.LoadCuratedShelves(Plugin.Instance?.Configuration.CuratedFilePath);
        return Ok(new { shelves });
    }

    [HttpGet("browse")]
    [Authorize]
    public async Task<IActionResult> Browse(
        [FromQuery] string type,
        [FromQuery] string shelf,
        [FromQuery] int page = 1,
        CancellationToken ct = default)
    {
        if (!TryGetAuthenticatedUserId(out var userId))
        {
            return Unauthorized(new { message = "Sign in to Jellyfin." });
        }

        return await ExecuteAsync(() => _discoverService.BrowseAsync(userId, type, shelf, page, ct)).ConfigureAwait(false);
    }

    [HttpGet("status/{mediaType}/{mediaId:int}")]
    [Authorize]
    public async Task<IActionResult> GetStatus(
        [FromRoute] string mediaType,
        [FromRoute] int mediaId,
        CancellationToken ct = default)
    {
        if (!TryGetAuthenticatedUserId(out var userId))
        {
            return Unauthorized(new { message = "Sign in to Jellyfin." });
        }

        return await ExecuteAsync(() => _discoverService.GetItemStatusAsync(userId, mediaType, mediaId, ct)).ConfigureAwait(false);
    }

    [HttpPost("movie/{movieId:int}")]
    [Authorize]
    public async Task<IActionResult> RequestMovie([FromRoute] int movieId, CancellationToken ct = default)
    {
        if (!TryGetAuthenticatedUserId(out var userId))
        {
            return Unauthorized(new { message = "Sign in to Jellyfin." });
        }

        return await ExecuteAsync(async () =>
        {
            await _discoverService.RequestMovieAsync(userId, movieId, ct).ConfigureAwait(false);
            return new { requested = true };
        }).ConfigureAwait(false);
    }

    [HttpPost("tv/{tvId:int}")]
    [Authorize]
    public async Task<IActionResult> RequestTv(
        [FromRoute] int tvId,
        [FromBody] TvRequestBody? body,
        CancellationToken ct = default)
    {
        if (!TryGetAuthenticatedUserId(out var userId))
        {
            return Unauthorized(new { message = "Sign in to Jellyfin." });
        }

        return await ExecuteAsync(async () =>
        {
            await _discoverService.RequestTvAsync(userId, tvId, body?.Seasons, ct).ConfigureAwait(false);
            return new { requested = true };
        }).ConfigureAwait(false);
    }

    [HttpPost("admin/test")]
    [Authorize(Policy = "RequiresElevation")]
    public async Task<IActionResult> TestConnection([FromBody] TestConnectionBody? body, CancellationToken ct = default)
    {
        var cfg = Plugin.Instance?.Configuration;
        var seerrUrl = string.IsNullOrWhiteSpace(body?.SeerrUrl) ? cfg?.SeerrUrl : body.SeerrUrl;
        var seerrApiKey = string.IsNullOrWhiteSpace(body?.SeerrApiKey) ? cfg?.SeerrApiKey : body.SeerrApiKey;
        var jellyfinUsers = _userManager.GetUsers()
            .Select(u => (u.Id, u.Username))
            .ToList();
        var result = await _discoverService.TestConnectionAsync(seerrUrl, seerrApiKey, jellyfinUsers, ct).ConfigureAwait(false);
        return Ok(result);
    }

    private bool TryGetAuthenticatedUserId(out Guid userId)
    {
        userId = Guid.Empty;
        var claim = User.Claims.FirstOrDefault(c => c.Type.Equals("Jellyfin-UserId", StringComparison.OrdinalIgnoreCase))?.Value;
        if (!Guid.TryParse(claim, out userId) || userId == Guid.Empty)
        {
            return false;
        }

        return _userManager.GetUserById(userId) is not null;
    }

    private async Task<IActionResult> ExecuteAsync<T>(Func<Task<T>> action)
    {
        Response.Headers.CacheControl = "no-store";
        try
        {
            return Ok(await action().ConfigureAwait(false));
        }
        catch (DiscoverException ex)
        {
            return StatusCode(ex.StatusCode, new { message = ex.Message });
        }
    }

    private static byte[] LoadEmbeddedResource(string resourceName)
    {
        var asm = Assembly.GetExecutingAssembly();
        using var stream = asm.GetManifestResourceStream(resourceName)
            ?? throw new InvalidOperationException($"Missing embedded resource: {resourceName}");
        using var ms = new MemoryStream();
        stream.CopyTo(ms);
        return ms.ToArray();
    }
}
