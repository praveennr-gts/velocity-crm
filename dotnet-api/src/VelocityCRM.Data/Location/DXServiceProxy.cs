// Minimal WCF proxy for the Gabriels DX taxonomy service.
// Only includes types needed for GetRegionsByNameWithCountAsync.
// Namespace and DataContract attributes match the production service WSDL exactly.
// Service endpoint: net.tcp://client.dx-production.gabriels.net/RENO/v8.4.2/DXService.svc

using System.Runtime.Serialization;
using System.ServiceModel;

namespace VelocityCRM.Data.Location;

// ── Service contract ──────────────────────────────────────────────────────

[ServiceContract(ConfigurationName = "Gabriels.CRM.BusinessLayer.DXService.IRenoDxService")]
public interface IRenoDxService
{
    [OperationContract(
        Action      = "http://tempuri.org/IRenoDxService/GetRegionsByNameWithCount",
        ReplyAction = "http://tempuri.org/IRenoDxService/GetRegionsByNameWithCountResponse")]
    Task<RegionsByNameWithCountResponse> GetRegionsByNameWithCountAsync(RegionsByNameWithCountRequest request);
}

// ── Request types ─────────────────────────────────────────────────────────

[DataContract(Name = "OverrideContext",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Requests.Override")]
public class OverrideContext
{
    [DataMember] public byte?  FallbackIdLanguage { get; set; }
    [DataMember] public ushort IdAccountGroup     { get; set; }
    [DataMember] public byte   IdLanguage         { get; set; }
    [DataMember] public ushort IdWebsite          { get; set; }
    [DataMember] public ushort PortNumber         { get; set; }
}

[DataContract(Name = "WithCountRequestConnectionInfo",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Requests.RequestData.ConnectionInfo")]
public class WithCountRequestConnectionInfo
{
    [DataMember] public string? Host  { get; set; }
    [DataMember] public string? Index { get; set; }
}

[DataContract(Name = "WithCountRequestClient",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Requests.RequestData.ClientData")]
public class WithCountRequestClient
{
    [DataMember] public int     AccountGroupId    { get; set; }
    [DataMember] public int     ServiceClientId   { get; set; }
    [DataMember] public string? BackfillClientIds { get; set; }
    [DataMember] public string? GlsIdClient       { get; set; }
    [DataMember] public int     GlsWLevel         { get; set; } = -1;
}

[DataContract(Name = "FilterGroup",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Requests.RequestData.FilterData.Groups")]
public class FilterGroup
{
    [DataMember] public FilterOperator Operator { get; set; } = FilterOperator.Or;
    [DataMember] public object[]?      Filters  { get; set; } = [];
}

[DataContract(Name = "FilterGroupsListContainer",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Requests.RequestData.FilterData.Groups")]
public class FilterGroupsListContainer
{
    [DataMember] public FilterGroup[]? Groups { get; set; }
}

[DataContract(Name = "FiltersWithKeyContainer",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Requests.RequestData.FilterData")]
public class FiltersWithKeyContainer
{
    [DataMember] public FilterGroupsListContainer[]? FilterGroupsContainers { get; set; }
    [DataMember] public string?                      UniqueKey              { get; set; } = string.Empty;
}

[DataContract(Name = "WithCountRequestData",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Requests.RequestData")]
public class WithCountRequestData
{
    [DataMember] public ushort                         IdWebsite      { get; set; }
    [DataMember] public string?                        Channel        { get; set; }
    [DataMember] public WithCountRequestConnectionInfo? ConnectionInfo { get; set; }
    [DataMember] public WithCountRequestClient?         Client         { get; set; }
    [DataMember] public FiltersWithKeyContainer?        Filters        { get; set; }
}

[DataContract(Name = "WithCountRequest",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Requests")]
public class WithCountRequest
{
    [DataMember] public OverrideContext?    OverrideContext    { get; set; }
    [DataMember] public WithCountRequestData? WithCountRequestData { get; set; }
}

[DataContract(Name = "RegionsByNameWithCountRequest",
    Namespace = "http://schemas.datacontract.org/2004/07/Application.ResponseGetters.Specialized.Regions.ByName.WithCount.Request")]
public class RegionsByNameWithCountRequest : WithCountRequest
{
    [DataMember] public string?    SearchTerm             { get; set; }
    [DataMember] public byte[]?    SrLevels               { get; set; }
    [DataMember] public int        MaxResultsNumber       { get; set; } = 50;
    [DataMember] public int        Offset                 { get; set; } = 0;
    [DataMember] public bool       UseSearchTermVariations { get; set; } = false;
    [DataMember] public DxSortType SortType               { get; set; } = DxSortType.NameMatchRankingFirst;
    // Note: NO LocationSortType — not a field on RegionsByNameWithCountRequest
}

// ── Response types ────────────────────────────────────────────────────────

[DataContract(Name = "DiagnosticsData",
    Namespace = "http://schemas.datacontract.org/2004/07/Application.ResponseGetters.Specialized._Common.Response.Diagnostics")]
public class DiagnosticsData
{
    [DataMember] public bool    IsGetterPopulated  { get; set; }
    [DataMember] public bool    Success            { get; set; }
    [DataMember] public string? UnsuccessfulReason { get; set; }
}

[DataContract(Name = "RenoRegion",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Entities")]
public class RenoRegion
{
    [DataMember] public decimal Id                  { get; set; }
    [DataMember] public string? Name                { get; set; }
    [DataMember] public double  SRLevel             { get; set; }
    [DataMember] public string? City                { get; set; }
    [DataMember] public string? State               { get; set; }
    [DataMember] public string? StateAbbreviation   { get; set; }
    [DataMember] public string? Country             { get; set; }
    [DataMember] public string? CountryAbbreviation { get; set; }
    [DataMember] public string? SEOPath             { get; set; }
    [DataMember] public decimal CityRegionId        { get; set; }
    [DataMember] public decimal StateRegionId       { get; set; }
    [DataMember] public decimal CountryRegionId     { get; set; }
    [DataMember] public decimal Latitude            { get; set; }
    [DataMember] public decimal Longitude           { get; set; }
}

[DataContract(Name = "RenoRegionWithCount",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Entities")]
public class RenoRegionWithCount
{
    [DataMember] public RenoRegion? Region { get; set; }
    [DataMember] public long        Count  { get; set; }
}

// Grandparent — holds Result array + Diagnostics.
// KnownType attributes are required for WCF binary encoding to identify array element types.
[DataContract(Name = "ResponseOfArrayOfRenoRegionWithCountDiagnosticsDataUM7Ei9oH",
    Namespace = "http://schemas.datacontract.org/2004/07/Application.ResponseGetters.Specialized._Common.Response")]
[KnownType(typeof(ListOfEntitiesResponseOfRenoRegionWithCount))]
[KnownType(typeof(RegionsByNameWithCountResponse))]
[KnownType(typeof(RenoRegionWithCount))]
[KnownType(typeof(RenoRegion))]
[KnownType(typeof(DiagnosticsData))]
public class ResponseOfArrayOfRenoRegionWithCount
{
    [DataMember] public RenoRegionWithCount[]? Result      { get; set; }
    [DataMember] public DiagnosticsData?       Diagnostics { get; set; }
}

// Intermediate — exact DataContract name from Reference.cs line 3054. Empty body.
[DataContract(Name = "ListOfEntitiesResponseOfRenoRegionWithCountDiagnosticsDataUM7Ei9oH",
    Namespace = "http://schemas.datacontract.org/2004/07/Application.ResponseGetters.Specialized._Common.Response")]
[KnownType(typeof(RegionsByNameWithCountResponse))]
public class ListOfEntitiesResponseOfRenoRegionWithCount : ResponseOfArrayOfRenoRegionWithCount { }

// Concrete response — Reference.cs line 3141.
[DataContract(Name = "RegionsByNameWithCountResponse",
    Namespace = "http://schemas.datacontract.org/2004/07/Application.ResponseGetters.Specialized.Regions.ByName.WithCount.Response")]
public class RegionsByNameWithCountResponse : ListOfEntitiesResponseOfRenoRegionWithCount
{
    [DataMember] public int TotalCount { get; set; }
}

// ── Enums ─────────────────────────────────────────────────────────────────

[DataContract(Name = "SortType",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Requests.Sort")]
public enum DxSortType : int
{
    [EnumMember] NameMatchRankingFirst = 0,
    [EnumMember] ListingsTypeFirst = 1,
    [EnumMember] ListingsTypeFirstThenCountThenNameMatchRanking = 2,
    [EnumMember] CountFirstThenNameMatchRanking = 3,
}

[DataContract(Name = "Operator",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Requests.RequestData.FilterData.Groups")]
public enum FilterOperator : int
{
    [EnumMember] Or  = 0,
    [EnumMember] And = 1,
}

// Region SR level constants.
// SRLevel in the RESPONSE (RenoRegion.SRLevel) uses 0-6 double values.
// SrLevels in the REQUEST byte array uses the actual RegionLevels enum integer values
// from the legacy DX service (confirmed via debugger): 30=City, 50=State, 70=StateGroup,
// 80=Neighborhood, 40=Country, 90=County, 60=Zip.
public static class SrLevel
{
    // Response SRLevel double values (for grouping returned regions)
    public const double Country      = 0;
    public const double State        = 1;
    public const double City         = 2;
    public const double Neighborhood = 3;
    public const double County       = 4;
    public const double StateGroup   = 5;
    public const double Zip          = 6;

    // Request SrLevels byte array — actual RegionLevels enum values expected by DX service
    public static readonly byte[] All = [30, 50, 70, 80, 40, 90, 60];
}
