namespace VelocityCRM.Api.Requests.Tasks;

public record CreateTaskRequest(
    string    Title,
    Guid?     ContactId   = null,
    string?   DueAt       = null,
    string?   CompletedAt = null);

public record UpdateTaskRequest(
    string?   Title       = null,
    Guid?     ContactId   = null,
    string?   DueAt       = null,
    string?   CompletedAt = null);
