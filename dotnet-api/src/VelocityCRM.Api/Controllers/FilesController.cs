using Microsoft.AspNetCore.Mvc;

namespace VelocityCRM.Api.Controllers;

/// <summary>File upload — saves files to configured storage and returns their public URL.</summary>
[ApiController]
[Route("api/files")]
[Produces("application/json")]
public class FilesController(IConfiguration configuration) : ControllerBase
{
    [HttpPost("upload-public")]
    [DisableRequestSizeLimit]
    [RequestFormLimits(MultipartBodyLengthLimit = 20 * 1024 * 1024)]
    [ProducesResponseType(200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(401)]
    [ProducesResponseType(500)]
    public async Task<IActionResult> UploadPublic()
    {
        // Service-key auth: Next.js passes VELOCITY_API_KEY; we check it against LegacyApi:ServiceKey.
        // Fail closed — if the key is missing or still a placeholder the endpoint is unreachable.
        var expectedKey = configuration["LegacyApi:ServiceKey"];
        if (string.IsNullOrEmpty(expectedKey) || expectedKey == "REPLACE_ME_WITH_RANDOM_SECRET")
            return StatusCode(503, new { error = "File service is not configured. Set LegacyApi:ServiceKey in the server environment." });
        Request.Headers.TryGetValue("X-API-Key", out var receivedKey);
        if (receivedKey != expectedKey)
            return Unauthorized(new { error = "Invalid API key." });

        if (!Request.HasFormContentType || Request.Form.Files.Count == 0)
            return BadRequest(new { error = "No file uploaded" });

        var basePath = configuration["FileStorage:PublicBasePath"]
            ?? Path.Combine(Path.GetTempPath(), "velocity-uploads");
        var baseUrl = configuration["FileStorage:PublicBaseUrl"]
            ?? "https://velocity.gabriels.net/uploads";

        Directory.CreateDirectory(basePath);

        var file = Request.Form.Files[0];
        var ext  = Path.GetExtension(file.FileName).ToLowerInvariant();
        var name = $"{Guid.NewGuid()}{ext}";
        var dest = Path.Combine(basePath, name);

        try
        {
            await using var fs = System.IO.File.Create(dest);
            await file.CopyToAsync(fs);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = $"Failed to save file: {ex.Message}" });
        }

        var url = $"{baseUrl.TrimEnd('/')}/{name}";
        return Ok(new
        {
            data        = new[] { new { Url = url } },
            title       = "Upload Successful",
            text        = "File uploaded successfully",
            refresh     = false,
            status      = true,
            IdParentFile = (object?)null,
        });
    }
}
