using System.Net;
using System.Net.Http;
using Jellyfin.Plugin.Discover.Services;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace Jellyfin.Plugin.Discover;

/// <summary>
/// Registers Discover backend services, no-redirect HttpClient, and request-time script injection middleware.
/// </summary>
public class PluginServiceRegistrator : IPluginServiceRegistrator
{
    public const string SeerrHttpClientName = "Jellyfin.Plugin.Discover.Seerr";

    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddHttpClient(SeerrHttpClientName)
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
            {
                AllowAutoRedirect = false,
                AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate,
                PooledConnectionLifetime = TimeSpan.FromMinutes(5)
            });

        serviceCollection.AddSingleton<ReleaseMetadataCache>();
        serviceCollection.AddSingleton<SeerrDiscoverService>();
        serviceCollection.AddSingleton<IStartupFilter, ScriptInjectionStartupFilter>();
    }
}
