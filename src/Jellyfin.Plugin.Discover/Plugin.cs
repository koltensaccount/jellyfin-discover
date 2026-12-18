using System;
using System.Collections.Generic;
using Jellyfin.Plugin.Discover.Configuration;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;

namespace Jellyfin.Plugin.Discover;

/// <summary>
/// Main Jellyfin Discover plugin entry point.
/// </summary>
public class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    public static readonly Guid PluginGuid = new("d7e4b2c1-9a3f-48d6-b512-7c9f3a6e4108");

    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer xmlSerializer)
        : base(applicationPaths, xmlSerializer)
    {
        Instance = this;
    }

    public static Plugin? Instance { get; private set; }

    public override string Name => "Discover";

    public override Guid Id => PluginGuid;

    public override string Description =>
        "Scrollable anti-slop Discover page for Jellyfin Web powered by Seerr, with strict TMDB digital-release verification and TV season selection.";

    public IEnumerable<PluginPageInfo> GetPages()
    {
        return
        [
            new PluginPageInfo
            {
                Name = Name,
                EmbeddedResourcePath = $"{GetType().Namespace}.Configuration.configPage.html"
            }
        ];
    }
}
