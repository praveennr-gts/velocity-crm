namespace VelocityCRM.Core.Auth;

public class AppUserContext
{
    public Guid    Id                { get; set; }
    public int?    IdAppUserContext  { get; set; }  // IdAppUserContext — passed to admin API + DX service
    public Guid    AppUserId         { get; set; }
    public int?    IdAccountGroup    { get; set; }
    public int?    IdAccount         { get; set; }
    public string? IdAgent           { get; set; }
    public int?    IdWebsite         { get; set; }
    public int     RecordType        { get; set; } = 2;
    public string  Name              { get; set; } = "";
    public bool    IsDefault         { get; set; }
    public bool    IsActive          { get; set; }
    public string? AccountHierarchy  { get; set; }
    public string? Dashboard         { get; set; }
}
