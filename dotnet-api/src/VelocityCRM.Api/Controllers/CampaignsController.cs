using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.Campaigns;
using VelocityCRM.Core.Contacts;

namespace VelocityCRM.Api.Controllers;

[Route("api/contacts/{contactId}/campaigns")]
public class CampaignsController(
    IContactRepository contacts,
    ICampaignRepository campaigns) : ApiControllerBase
{
    /// <summary>
    /// Returns drip campaigns the contact is enrolled in, with open/click stats.
    /// Lookup is by the contact's primary email address (mailer schema stores email,
    /// not the Velocity UUID). contactId may be a UUID or a Fastify numeric string ID;
    /// if not a valid UUID the contact won't be in the .NET contacts table so we
    /// return an empty list rather than 404.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(IEnumerable<ContactCampaign>), 200)]
    public async Task<IActionResult> List(string contactId)
    {
        if (!Guid.TryParse(contactId, out var contactGuid))
            return Ok(Array.Empty<ContactCampaign>());

        var contact = await contacts.GetAsync(OrgId, contactGuid);
        if (contact is null) return Ok(Array.Empty<ContactCampaign>());

        if (string.IsNullOrWhiteSpace(contact.Email))
            return Ok(Array.Empty<ContactCampaign>());

        var items = await campaigns.GetByContactEmailAsync(contact.Email);
        return Ok(items);
    }
}
