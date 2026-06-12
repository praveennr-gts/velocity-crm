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
    // Used when suggestWithCount=false — no ES connection needed, simpler request.
    [OperationContract(
        Action      = "http://tempuri.org/IRenoDxService/GetRegionsByName",
        ReplyAction = "http://tempuri.org/IRenoDxService/GetRegionsByNameResponse")]
    Task<RegionsByNameResponse> GetRegionsByNameAsync(RegionsByNameRequest request);

    // Used when suggestWithCount=true — requires WithCountRequestData with ES connection.
    [OperationContract(
        Action      = "http://tempuri.org/IRenoDxService/GetRegionsByNameWithCount",
        ReplyAction = "http://tempuri.org/IRenoDxService/GetRegionsByNameWithCountResponse")]
    Task<RegionsByNameWithCountResponse> GetRegionsByNameWithCountAsync(RegionsByNameWithCountRequest request);
}

// ── Simpler request (no ES needed) ───────────────────────────────────────

// RegionsByNameRequest extends WithOverrideRequest only — no WithCountRequestData.
[DataContract(Name = "RegionsByNameRequest",
    Namespace = "http://schemas.datacontract.org/2004/07/Application.ResponseGetters.Specialized.Regions.ByName.WithoutCount.Request")]
public class RegionsByNameRequest : WithOverrideRequestBase
{
    [DataMember] public string?  SearchTerm             { get; set; }
    [DataMember] public byte[]?  SrLevels               { get; set; }
    [DataMember] public int      MaxResultsNumber       { get; set; } = 1500;
    [DataMember] public int      Offset                 { get; set; } = 0;
    [DataMember] public bool     UseSearchTermVariations { get; set; } = false;
}

// WithOverrideRequest base (only OverrideContext, no ES/count data)
[DataContract(Name = "WithOverrideRequest",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Requests")]
[KnownType(typeof(RegionsByNameRequest))]
[KnownType(typeof(WithCountRequest))]
[KnownType(typeof(RegionsByNameWithCountRequest))]
public class WithOverrideRequestBase
{
    [DataMember] public OverrideContext? OverrideContext { get; set; }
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
[KnownType(typeof(RegionsByNameWithCountRequest))]
public class WithCountRequest : WithOverrideRequestBase
{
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

// BaseEntity — parent of RenoRegion; holds Id, Name, SEOPath.
[DataContract(Name = "BaseEntity",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Entities.Abstract")]
[KnownType(typeof(RenoRegion))]
public class BaseEntity
{
    [DataMember] public decimal Id           { get; set; }
    [DataMember] public string? Name         { get; set; }
    [DataMember] public string? SEOPath      { get; set; }
    [DataMember] public int     IdAccountGroup { get; set; }
    [DataMember] public int     IdLanguage   { get; set; }
    [DataMember] public int     IdWebsite    { get; set; }
}

[DataContract(Name = "RenoRegion",
    Namespace = "http://schemas.datacontract.org/2004/07/Domain.Entities")]
public class RenoRegion : BaseEntity
{
    [DataMember] public double  SRLevel             { get; set; }
    [DataMember] public string? City                { get; set; }
    [DataMember] public string? State               { get; set; }
    [DataMember] public string? StateAbbreviation   { get; set; }
    [DataMember] public string? Country             { get; set; }
    [DataMember] public string? CountryAbbreviation { get; set; }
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

// ── Without-count response hierarchy (RenoRegion[], not RenoRegionWithCount[]) ──

[DataContract(Name = "ResponseOfArrayOfRenoRegionDiagnosticsDataUM7Ei9oH",
    Namespace = "http://schemas.datacontract.org/2004/07/Application.ResponseGetters.Specialized._Common.Response")]
[KnownType(typeof(ListOfEntitiesResponseOfRenoRegion))]
[KnownType(typeof(RegionsByNameResponse))]
[KnownType(typeof(RenoRegion))]
[KnownType(typeof(DiagnosticsData))]
public class ResponseOfArrayOfRenoRegion
{
    [DataMember] public RenoRegion[]?    Result      { get; set; }
    [DataMember] public DiagnosticsData? Diagnostics { get; set; }
}

[DataContract(Name = "ListOfEntitiesResponseOfRenoRegionDiagnosticsDataUM7Ei9oH",
    Namespace = "http://schemas.datacontract.org/2004/07/Application.ResponseGetters.Specialized._Common.Response")]
[KnownType(typeof(RegionsByNameResponse))]
public class ListOfEntitiesResponseOfRenoRegion : ResponseOfArrayOfRenoRegion { }

[DataContract(Name = "RegionsByNameResponse",
    Namespace = "http://schemas.datacontract.org/2004/07/Application.ResponseGetters.Specialized.Regions.ByName.WithoutCount.Response")]
public class RegionsByNameResponse : ListOfEntitiesResponseOfRenoRegion
{
    [DataMember] public int TotalCount { get; set; }
}

// ── With-count response hierarchy (RenoRegionWithCount[]) ─────────────────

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

// RegionLevels enum values from Gabriels.CRM.Common.Utilities.RegionLevels
// Used BOTH in request SrLevels byte array AND in response RenoRegion.SRLevel double field.
// Confirmed from H:\CRM\Legacy\crm.leadmanagement\Gabriels.CRM.Common\Utilities\RegionLevels.cs
public static class SrLevel
{
    public const double CountryGroup = 20;
    public const double Country      = 30;
    public const double StateGroup   = 40;
    public const double State        = 50;
    public const double County       = 60;
    public const double City         = 70;
    public const double Neighborhood = 80;
    public const double Zip          = 90;

    // All levels for the SrLevels request byte array (excludes CountryGroup)
    public static readonly byte[] All = [30, 50, 70, 80, 40, 90, 60];
}
