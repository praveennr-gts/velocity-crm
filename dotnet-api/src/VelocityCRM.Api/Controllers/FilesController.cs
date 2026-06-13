using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace VelocityCRM.Api.Controllers;

/// <summary>File upload proxy — forwards multipart uploads to the AWS S3 service.</summary>
[ApiController]
[Route("api/files")]
[Produces("application/json")]
public class FilesController(IHttpClientFactory httpClientFactory, IConfiguration configuration) : ControllerBase
{
    /// <summary>
    /// Proxy a public multi-file upload to the legacy AWS service.
    /// Accepts multipart/form-data (same fields the frontend sends via addFiles()).
    /// </summary>
    [HttpPost("upload-public")]
    [Authorize]
    [ProducesResponseType(200)]
    [ProducesResponseType(401)]
    [ProducesResponseType(500)]
    public async Task<IActionResult> UploadPublic()
    {
        var uploadUrl = configuration["LegacyApi:AwsUploadUrl"]
            ?? throw new InvalidOperationException("LegacyApi:AwsUploadUrl is required");

        var client = httpClientFactory.CreateClient();

        // Forward the multipart form body as-is to the legacy AWS service proxy.
        var content = new MultipartFormDataContent();
        foreach (var file in Request.Form.Files)
        {
            var stream = file.OpenReadStream();
            var fileContent = new StreamContent(stream);
            fileContent.Headers.ContentType =
                new System.Net.Http.Headers.MediaTypeHeaderValue(file.ContentType);
            content.Add(fileContent, file.Name, file.FileName);
        }
        foreach (var field in Request.Form)
        {
            foreach (var val in field.Value)
                content.Add(new StringContent(val ?? ""), field.Key);
        }

        var response = await client.PostAsync(uploadUrl, content);
        var body = await response.Content.ReadAsStringAsync();

        if (response.IsSuccessStatusCode)
            return Content(body, "application/json");

        return StatusCode((int)response.StatusCode, new { error = body });
    }
}
