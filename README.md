# Jellyfin Discover

A Jellyfin plugin that adds a Discover page to Jellyfin Web, backed by Seerr.

## What it does

- Adds a scrollable Discover page (`#/discover`) with movie and TV shelves (Top Rated, Hidden Gems, New Releases, Classics, and genres).
- Filters movies to verified TMDB digital releases (`type === 4`, released on or before today UTC) so in-theater and disc-only titles are excluded.
- Shows a season picker for TV requests with only aired, unrequested seasons.
- Links titles already in your library directly to their Jellyfin page.
- Maps the signed-in Jellyfin user's ID to Seerr on the server so the Seerr API key never reaches the browser.
- Uses Jellyfin's CSS variables (`--jf-palette-*`, `--jf-card-borderRadius`) so it adapts to whatever theme you run.
- Injects its client script at request time via `IStartupFilter` without touching files on disk or requiring extra containers, reverse-proxy routes, or helper plugins.
- Includes a 4-point setup check in plugin settings (Seerr reachability/init, API key, Jellyfin user sync, Radarr/Sonarr).

## Requirements

- Jellyfin 12.0 to 12.4+
- Seerr (v3.5+) connected to Jellyfin, Radarr, and Sonarr with your Jellyfin users imported

## Install

1. In Jellyfin, open **Dashboard > Plugins > Repositories** and add:
   - **Name:** `Discover`
   - **URL:** `https://raw.githubusercontent.com/koltensaccount/jellyfin-discover/main/manifest.json`
2. Open **Catalog**, install **Discover**, and restart Jellyfin.
3. Open **Dashboard > Plugins > Discover**:
   - Enter your internal **Seerr URL** (for example `http://127.0.0.1:5055` or `http://seerr:5055`).
   - Enter your **Seerr API Key** (from Seerr **Settings > General**).
   - Click **Run Setup Check**, then **Save**.
4. Reload Jellyfin Web. **Discover** will appear in the top bar.

## Settings

| Setting | Default | Notes |
| --- | --- | --- |
| Seerr URL | *(required)* | Address reachable from the Jellyfin server |
| Seerr API Key | *(required)* | Stored on the server only |
| Digital Release Region | `ANY` | `ANY` for worldwide, or a 2-letter ISO code (`US`, `GB`, etc.) |
| Require Digital Release | `true` | Require TMDB type 4 digital release on or before today (UTC) |
| Hide Home Favorites Tab | `false` | Hides the Favorites tab in Jellyfin Web |
| Curated Shelves JSON File | *(empty)* | Optional path to a local JSON file with extra shelves shown at the top |
| Disable Script Injection Middleware | `false` | Disables automatic `index.html` script injection if you load `/Discover/client.js` yourself |

## Building from source

Requires the .NET 10 SDK:

```sh
dotnet test tests/Jellyfin.Plugin.Discover.Tests/Jellyfin.Plugin.Discover.Tests.csproj -c Release
dotnet build src/Jellyfin.Plugin.Discover/Jellyfin.Plugin.Discover.csproj -c Release -p:JellyfinVersion=12.4.0
```

Pushing a version tag (`v1.0.0`) runs [plugin-release.yml](./.github/workflows/plugin-release.yml), which builds packages for Jellyfin 12.0 through 12.4, publishes a GitHub Release, and updates `manifest.json`.

This product uses the TMDB API but is not endorsed or certified by TMDB.
