namespace VelocityCRM.Api.Requests.Tasks;

public record CreateTaskRequest(
    string    Title,
    string?     ContactId   = null,
    string?   DueAt       = null,
    string?   CompletedAt = null);

public record UpdateTaskRequest(
    string?   Title       = null,
    string?     ContactId   = null,
    string?   DueAt       = null,
    string?   CompletedAt = null);
