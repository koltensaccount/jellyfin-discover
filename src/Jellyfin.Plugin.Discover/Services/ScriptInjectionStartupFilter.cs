using System;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Discover.Services;

/// <summary>
/// Injects the Discover client loader &lt;script&gt; tag into jellyfin-web's index.html at request time.
/// Uses standard ASP.NET Core IStartupFilter so it requires zero third-party plugins (no File Transformation,
/// no Custom Tabs, no JavaScript Injector) and never mutates read-only container files on disk.
/// </summary>
public sealed class ScriptInjectionStartupFilter : IStartupFilter
{
    private const string Marker = "<!-- jellyfin-plugin-discover -->";
    private readonly ILogger<ScriptInjectionStartupFilter> _logger;
    private int _loggedOnce;

    public ScriptInjectionStartupFilter(ILogger<ScriptInjectionStartupFilter> logger)
    {
        _logger = logger;
    }

    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next)
    {
        return app =>
        {
            app.Use(InvokeAsync);
            next(app);
        };
    }

    private async Task InvokeAsync(HttpContext context, Func<Task> nextMw)
    {
        var path = context.Request.Path.Value;
        if (!HttpMethods.IsGet(context.Request.Method) || !TryExtractBasePrefix(path, out var basePrefix))
        {
            await nextMw().ConfigureAwait(false);
            return;
        }

        var cfg = Plugin.Instance?.Configuration;
        if (cfg is null || cfg.DisableScriptInjectionMiddleware)
        {
            await nextMw().ConfigureAwait(false);
            return;
        }

        // Request an uncompressed full response so we can safely rewrite index.html in memory
        // and never let browsers stick on a stale 304 pre-plugin index.html.
        context.Request.Headers.Remove("Accept-Encoding");
        context.Request.Headers.Remove("Range");
        context.Request.Headers.Remove("If-Range");
        context.Request.Headers.Remove("If-None-Match");
        context.Request.Headers.Remove("If-Modified-Since");

        var originalBody = context.Response.Body;
        using var buffer = new MemoryStream();
        context.Response.Body = buffer;
        try
        {
            await nextMw().ConfigureAwait(false);
        }
        catch
        {
            context.Response.Body = originalBody;
            throw;
        }

        context.Response.Body = originalBody;
        buffer.Seek(0, SeekOrigin.Begin);

        var isHtml = context.Response.StatusCode == StatusCodes.Status200OK
            && (context.Response.ContentType?.Contains("text/html", StringComparison.OrdinalIgnoreCase) ?? false);

        if (!isHtml)
        {
            await buffer.CopyToAsync(originalBody).ConfigureAwait(false);
            return;
        }

        string html;
        using (var reader = new StreamReader(buffer, Encoding.UTF8, detectEncodingFromByteOrderMarks: true, bufferSize: 1024, leaveOpen: true))
        {
            html = await reader.ReadToEndAsync().ConfigureAwait(false);
        }

        try
        {
            if (!html.Contains(Marker, StringComparison.OrdinalIgnoreCase))
            {
                var bodyClose = html.LastIndexOf("</body>", StringComparison.OrdinalIgnoreCase);
                if (bodyClose >= 0)
                {
                    var version = Plugin.Instance?.Version?.ToString() ?? "1.0.0.0";
                    var scriptSrc = $"{basePrefix}/Discover/client.js?v={Uri.EscapeDataString(version)}";
                    var snippet = $"\n{Marker}\n<script src=\"{scriptSrc}\" defer></script>\n";
                    html = html[..bodyClose] + snippet + html[bodyClose..];

                    if (Interlocked.Exchange(ref _loggedOnce, 1) == 0)
                    {
                        _logger.LogInformation("Discover plugin: injected client loader into jellyfin-web index.html.");
                    }
                }
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Discover plugin: error injecting script tag; serving original index.html.");
        }

        var bytes = Encoding.UTF8.GetBytes(html);
        context.Response.ContentType = "text/html; charset=utf-8";
        context.Response.ContentLength = bytes.Length;
        context.Response.Headers.Remove("ETag");
        context.Response.Headers.Remove("Last-Modified");
        context.Response.Headers.Remove("Accept-Ranges");
        context.Response.Headers.CacheControl = "no-cache";
        await originalBody.WriteAsync(bytes).ConfigureAwait(false);
    }

    public static bool TryExtractBasePrefix(string? path, out string basePrefix)
    {
        basePrefix = string.Empty;
        if (string.IsNullOrEmpty(path))
        {
            return false;
        }

        string[] suffixes = ["/web/index.html", "/web/"];
        foreach (var suffix in suffixes)
        {
            if (path.EndsWith(suffix, StringComparison.OrdinalIgnoreCase))
            {
                basePrefix = path[..^suffix.Length].TrimEnd('/');
                return true;
            }
        }

        if (path.Equals("/web", StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }

        return false;
    }
}
