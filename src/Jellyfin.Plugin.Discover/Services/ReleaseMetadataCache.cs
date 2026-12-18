using System;
using System.Collections.Generic;

namespace Jellyfin.Plugin.Discover.Services;

public readonly record struct CacheLookupResult(bool Hit, DateOnly? EarliestDigitalDate);

/// <summary>
/// Thread-safe bounded LRU memory cache storing validated movie digital release dates (or confirmed null absence).
/// Never caches lookup errors or user-specific data. Callers recheck date &lt;= todayUtc on every read so
/// midnight rollovers take effect immediately.
/// </summary>
public sealed class ReleaseMetadataCache
{
    private sealed record Entry(string Key, DateOnly? EarliestDigitalDate, DateTimeOffset ExpiresAt);

    private readonly object _lock = new();
    private readonly int _maxEntries;
    private readonly TimeSpan _releasedTtl;
    private readonly TimeSpan _unreleasedTtl;
    private readonly Func<DateTimeOffset> _utcNow;
    private readonly Dictionary<string, LinkedListNode<Entry>> _map = new(StringComparer.Ordinal);
    private readonly LinkedList<Entry> _lru = new();

    public ReleaseMetadataCache()
        : this(5000, TimeSpan.FromHours(24), TimeSpan.FromHours(1), () => DateTimeOffset.UtcNow)
    {
    }

    public ReleaseMetadataCache(
        int maxEntries,
        TimeSpan releasedTtl,
        TimeSpan unreleasedTtl,
        Func<DateTimeOffset> utcNow)
    {
        _maxEntries = Math.Max(1, maxEntries);
        _releasedTtl = releasedTtl;
        _unreleasedTtl = unreleasedTtl;
        _utcNow = utcNow;
    }

    private static string MakeKey(int movieId, string? region) => $"{movieId}:{region ?? "ANY"}";

    public int Count
    {
        get
        {
            lock (_lock)
            {
                return _map.Count;
            }
        }
    }

    public CacheLookupResult Get(int movieId, string? region)
    {
        var key = MakeKey(movieId, region);
        lock (_lock)
        {
            if (!_map.TryGetValue(key, out var node))
            {
                return new CacheLookupResult(false, null);
            }

            if (_utcNow() >= node.Value.ExpiresAt)
            {
                _lru.Remove(node);
                _map.Remove(key);
                return new CacheLookupResult(false, null);
            }

            _lru.Remove(node);
            _lru.AddLast(node);
            return new CacheLookupResult(true, node.Value.EarliestDigitalDate);
        }
    }

    public void Set(int movieId, string? region, DateOnly? earliestDigitalDate, DateOnly todayUtc)
    {
        var key = MakeKey(movieId, region);
        var isReleased = earliestDigitalDate is not null && earliestDigitalDate.Value <= todayUtc;
        var expiresAt = _utcNow() + (isReleased ? _releasedTtl : _unreleasedTtl);
        var entry = new Entry(key, earliestDigitalDate, expiresAt);

        lock (_lock)
        {
            if (_map.TryGetValue(key, out var existing))
            {
                _lru.Remove(existing);
                _map.Remove(key);
            }
            else if (_map.Count >= _maxEntries && _lru.First is not null)
            {
                var oldest = _lru.First;
                _lru.RemoveFirst();
                _map.Remove(oldest.Value.Key);
            }

            var node = _lru.AddLast(entry);
            _map[key] = node;
        }
    }
}
