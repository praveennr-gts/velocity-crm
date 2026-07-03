namespace VelocityCRM.Core.DomainSsl;

public record BrokerDomainDto
{
    public string? DomainName    { get; init; }
    public bool    IsOwnDomain   { get; init; }
    public bool    IsSslEnabled  { get; init; }
    public bool    IsSslAdded    { get; init; }
}

public record SaveBrokerDomainRequest(string? DomainName, bool IsOwnDomain);

public record AgentDomainDto
{
    public string? DomainName    { get; init; }
    public bool    HasSslCert    { get; init; }
    public bool    IsOwnDomain   { get; init; }
    public int     ProcessStatus { get; init; }
}

public record SaveAgentDomainRequest(string? DomainName, bool IsOwnDomain);

public record BrokerSslStatusDto
{
    public string?          DomainName     { get; init; }
    public string?          ProcessStatus  { get; init; }  // ssl_process_status enum value
    public DateTimeOffset?  RequestedAt    { get; init; }
}

public record AgentSslStatusDto
{
    public string?          DomainName     { get; init; }
    public int              ProcessStatus  { get; init; }
    public bool             RetryStatus    { get; init; }
    public DateTimeOffset?  CreatedAt      { get; init; }
    public DateTimeOffset?  CompletedAt    { get; init; }
}

public record SetBrokerSslCertificateRequest(bool IsSslAdded, bool IsSslEnabled);
