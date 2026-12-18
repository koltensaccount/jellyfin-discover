# Jellyfin Discover

A Jellyfin plugin that adds a Seerr-backed Discover page, personalized recommendations, optional home screen shelves, and Library Order placement to Jellyfin Web.

## Screenshots

### Discover page

![Discover page with personalized recommendations and trending shelves](./docs/screenshots/discover-page.png)

### TV season request dialog

![TV request modal with aired season checkboxes](./docs/screenshots/discover-modal.png)

### Native Library Order integration

![User Profile Home settings showing Discover inside Library Order](./docs/screenshots/home-settings.png)

## What it does

- Adds a scrollable Discover page (`#/discover`) with personalized Recommended Movies and Recommended Shows shelves, Trending, New Releases, Top Rated, Hidden Gems, Classics, and genres.
- Generates Recommended Movies and Recommended Shows automatically per user from their Jellyfin favorites, watch history, and library via Seerr's recommendations API, excluding titles already in the library and falling back to Trending on new accounts.
- Adds Discover shelves to Jellyfin's native User Profile Home settings (`#/mypreferenceshome`) so each user can place Discover rows on their home screen alongside Continue Watching and Next Up.
- Adds Discover to Library Order in User Profile Home settings so each user can position the Discover button in the top navigation bar without modifying Jellyfin's library order config.
- Filters movies to verified TMDB digital releases (`type === 4`, released on or before today UTC) by default so in-theater and disc-only titles are excluded.
- Includes an opt-in rating and vote count filter (off by default) where admins can set their own minimum TMDB rating and minimum vote count floors.
- Shows a season picker for TV requests with only aired, unrequested seasons.
- Links titles already in your library directly to their Jellyfin page.
- Maps the signed-in Jellyfin user's ID to Seerr on the server so the Seerr API key never reaches the browser.
- Uses Jellyfin's CSS variables (`--jf-palette-*`, `--jf-card-borderRadius`) so it adapts to your active theme.
- Injects its client script at request time via `IStartupFilter` without editing files on disk or requiring extra containers, reverse-proxy routes, or helper plugins.
- Includes a 4-point setup check in plugin settings (Seerr reachability, API key, Jellyfin user sync, and Radarr/Sonarr status).

## Requirements

- Jellyfin 12.0 to 12.4+
- Seerr (v3.5+) connected to Jellyfin, Radarr, and Sonarr with your Jellyfin users imported

## Install

Discover works on stock Jellyfin with no theme or other Jellyfin plugins required. Setup requires only one API key (your Seerr API key), because Seerr already connects to TMDB, Radarr, and Sonarr.

1. In Jellyfin, open Dashboard, then Plugins, then Repositories, and add:
   - Name: `Discover`
   - URL: `https://raw.githubusercontent.com/koltensaccount/jellyfin-discover/main/manifest.json`
2. Open Catalog, install Discover, and restart Jellyfin.
3. Open Dashboard, then Plugins, then Discover (or click Discover in the top bar and click Open Discover settings):
   - Enter your internal Seerr URL (for example `http://127.0.0.1:5055` or `http://seerr:5055`).
   - Enter your Seerr API key (from Seerr Settings, then General).
   - Click Run Setup Check, then click Save.
4. Reload Jellyfin Web. Discover appears in the top bar, and Discover shelves and ordering options appear in User Profile Home settings.

## Settings

| Setting | Default | Notes |
| --- | --- | --- |
| Seerr URL | (required) | Address reachable from the Jellyfin server |
| Seerr API Key | (required) | Stored on the server only |
| Digital Release Region | `ANY` | `ANY` for worldwide, or a 2-letter ISO code (`US`, `GB`, etc.) |
| Require Digital Release | `true` | Require TMDB type 4 digital release on or before today (UTC) |
| Enable Rating and Vote Filter | `false` | Opt-in filter; when enabled, enforces Minimum Rating and Minimum Vote Count across shelves |
| Minimum TMDB Rating | `7.0` | Minimum TMDB rating (0 to 10) used when the rating filter is enabled |
| Minimum TMDB Vote Count | `200` | Minimum TMDB vote count used when the rating filter is enabled |
| Disable Script Injection Middleware | `false` | Disables automatic `index.html` script injection if you load `/Discover/client.js` manually |

## Building from source

Requires the .NET 10 SDK and Node.js 22+:

```sh
dotnet test tests/Jellyfin.Plugin.Discover.Tests/Jellyfin.Plugin.Discover.Tests.csproj -c Release
node --test tests/client-nav-order.test.mjs
dotnet build src/Jellyfin.Plugin.Discover/Jellyfin.Plugin.Discover.csproj -c Release -p:JellyfinVersion=12.4.0
```

Pushing a version tag (such as `v2.0.0`) runs [plugin-release.yml](./.github/workflows/plugin-release.yml), which builds packages for Jellyfin 12.0 through 12.4, publishes a GitHub Release, and updates `manifest.json`.

This product uses the TMDB API but is not endorsed or certified by TMDB.
