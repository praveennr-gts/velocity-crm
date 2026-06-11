using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Data.Location;

namespace VelocityCRM.Api.Controllers;

/// <summary>
/// Location autocomplete — mirrors StatsHandler.ashx GetFullLocationSuggestGrouped.
/// Queries the Gabriels DX taxonomy service for region suggestions (city, state,
/// county, neighborhood, zip, state group) based on a keyword.
/// </summary>
[ApiController]
[Route("api/location")]
[Authorize]
public class LocationController(LocationService locationService) : ControllerBase
{
    private int GetIdWebsite()
    {
        var val = User.FindFirst("org_id")?.Value;
        // org_id claim holds the org UUID; idWebsite comes from id_website claim if present
        var ws = User.FindFirst("id_website")?.Value;
        return int.TryParse(ws, out var n) ? n : 170; // fallback to default
    }

    private int GetIdAccountGroup()
    {
        var val = User.FindFirst("id_account_group")?.Value;
        return int.TryParse(val, out var n) ? n : 170;
    }

    /// <summary>
    /// Returns grouped location suggestions for the given keyword.
    /// Response shape: { cities, states, counties, neighborhoods, zipCodes, regions }
    /// Each group: [{ id, name, srLevel, city, state, stateAbbreviation, country, seoPath, displayName }]
    /// </summary>
    [HttpGet("suggest")]
    [ProducesResponseType(typeof(LocationSuggestResult), 200)]
    public async Task<IActionResult> Suggest(
        [FromQuery] string keyword,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(keyword) || keyword.Length < 2)
            return Ok(new LocationSuggestResult());

        var result = await locationService.SuggestAsync(
            keyword.Trim(),
            GetIdWebsite(),
            GetIdAccountGroup(),
            ct);

        return Ok(result);
    }
}
