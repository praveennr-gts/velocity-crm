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
        string esUrl, string alias, string agentLegacyId,
        ListingSearchParams p, CancellationToken ct = default);

    /// <summary>Get full listing detail by ES document ID.</summary>
    Task<ListingDocument?> GetByIdAsync(
        string esUrl, string alias, string listingId,
        CancellationToken ct = default);
}
