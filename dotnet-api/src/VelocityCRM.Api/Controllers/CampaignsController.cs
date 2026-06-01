using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.Campaigns;
using VelocityCRM.Core.Contacts;

namespace VelocityCRM.Api.Controllers;

[Route("api/contacts/{contactId:guid}/campaigns")]
public class CampaignsController(
    IContactRepository contacts,
    ICampaignRepository campaigns) : ApiControllerBase
{
    /// <summary>
    /// Returns drip campaigns the contact is enrolled in, with open/click stats.
    /// Lookup is by the contact's primary email address (mailer schema stores email,
    /// not the Velocity UUID).
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(IEnumerable<ContactCampaign>), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> List(Guid contactId)
    {
        var contact = await contacts.GetAsync(OrgId, contactId);
        if (contact is null) return NotFound();

        if (string.IsNullOrWhiteSpace(contact.Email))
            return Ok(Array.Empty<ContactCampaign>());

        var items = await campaigns.GetByContactEmailAsync(contact.Email);
        return Ok(items);
    }
}
