namespace VelocityCRM.Core.Listings;

public interface IListingsSearchService
{
    /// <summary>Search the agent's own listings (ViewMyListings).</summary>
    Task<ListingSearchResult> SearchAgentListingsAsync(
        string esUrl, string alias, string agentLegacyId,
        ListingSearchParams p, CancellationToken ct = default);

    /// <summary>Search company/office listings (ViewCompanyListings).</summary>
    Task<ListingSearchResult> SearchCompanyListingsAsync(
        string esUrl, string alias, string accountHierarchy,
        ListingSearchParams p, CancellationToken ct = default);

    /// <summary>Search sold listings (ViewSoldListings).</summary>
    Task<ListingSearchResult> SearchSoldListingsAsync(
        string esUrl, string alias, string accountHierarchy,
        ListingSearchParams p, CancellationToken ct = default);

    /// <summary>Search MLS listings (ViewMlsListings) — dataSourceType = Local MLS Listings.</summary>
    Task<ListingSearchResult> SearchMlsListingsAsync(
        string esUrl, string alias, string accountHierarchy,
        ListingSearchParams p, CancellationToken ct = default);

    /// <summary>Search listings shared with the agent (ViewSharedListings).</summary>
    Task<ListingSearchResult> SearchSharedListingsAsync(
        string esUrl, string alias, string agentLegacyId,
        ListingSearchParams p, CancellationToken ct = default);

    /// <summary>Search under-contract listings (ViewContractSignedListings).</summary>
    Task<ListingSearchResult> SearchContractListingsAsync(
        string esUrl, string alias, string accountHierarchy,
        ListingSearchParams p, CancellationToken ct = default);

    /// <summary>Search offline/pocket listings — uses the offline alias.</summary>
    Task<ListingSearchResult> SearchOfflineListingsAsync(
        string esUrl, string offlineAlias, string accountHierarchy,
        ListingSearchParams p, CancellationToken ct = default);

    /// <summary>Agent: wildcard ID search scoped to agent's account hierarchy.</summary>
    Task<ListingSearchResult> SearchAgentByIdPatternAsync(
        string esUrl, string alias, string agentLegacyId, string pattern,
        ListingSearchParams p, CancellationToken ct = default);

    /// <summary>BWS broker: wildcard ID search scoped to broker's idClient.</summary>
    Task<ListingSearchResult> SearchBwsByIdPatternAsync(
        string esUrl, string alias, int idWebsite, string pattern,
        ListingSearchParams p, CancellationToken ct = default);

    /// <summary>Get full listing detail by ES document ID.</summary>
    Task<ListingDocument?> GetByIdAsync(
        string esUrl, string alias, string listingId,
        CancellationToken ct = default);

    // ── BWS broker variants (idWebsite >= 5000) ──────────────────────────────
    // BWS brokers filter by idClient (integer) rather than account hierarchy.
    // The alias may be comma-separated when MLSes are selected.

    /// <summary>BWS broker: exclusive + MLS listings filtered by idClient + selected offices.</summary>
    Task<ListingSearchResult> SearchBwsListingsAsync(
        string esUrl, string alias, int idWebsite, IReadOnlyList<string> officeIds,
        ListingSearchParams p, CancellationToken ct = default);

    /// <summary>BWS broker: sold listings filtered by idClient + selected offices.</summary>
    Task<ListingSearchResult> SearchBwsSoldListingsAsync(
        string esUrl, string alias, int idWebsite, IReadOnlyList<string> officeIds,
        ListingSearchParams p, CancellationToken ct = default);

    /// <summary>BWS broker: under-contract listings filtered by idClient + selected offices.</summary>
    Task<ListingSearchResult> SearchBwsContractListingsAsync(
        string esUrl, string alias, int idWebsite, IReadOnlyList<string> officeIds,
        ListingSearchParams p, CancellationToken ct = default);

    /// <summary>BWS broker: all MLS listings from configured MLS feeds — no broker/office filter.</summary>
    Task<ListingSearchResult> SearchBwsMlsListingsAsync(
        string esUrl, string mlsOnlyAlias,
        ListingSearchParams p, CancellationToken ct = default);

    /// <summary>Get available search filter options (property types, market statuses).</summary>
    ListingSearchFilters GetSearchFilters();
}
