namespace VelocityCRM.Core.Contacts;

/// <summary>
/// A single row in the Recycle Bin list — either a soft-deleted contact or a
/// soft-deleted household sub-person whose parent contact is still live.
/// Contacts have Kind = null; people have Kind = "person" plus ParentId / ParentName.
/// </summary>
public class TrashItem
{
    public Guid      Id            { get; set; }
    public Guid      OrgId         { get; set; }
    public Guid?     AgentId       { get; set; }
    public string?   Name          { get; set; }
    public string?   FirstName     { get; set; }
    public string?   LastName      { get; set; }
    public string?   Email         { get; set; }
    public string?   Phone1        { get; set; }
    public string?   Status        { get; set; }
    public string?   Source        { get; set; }
    public DateTime? DeletedAt     { get; set; }
    public string?   DeletedSource { get; set; }
    public DateTime  CreatedAt     { get; set; }
    public DateTime  UpdatedAt     { get; set; }

    // Discriminator — set only for people items.
    public string?   Kind          { get; set; }   // "person" | null
    public Guid?     ContactId     { get; set; }   // person's parent contact id
    public Guid?     ParentId      { get; set; }   // same value, name expected by frontend
    public string?   ParentName    { get; set; }   // parent contact display name
}
