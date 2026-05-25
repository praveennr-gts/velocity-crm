using VelocityCRM.Core.Leads;

namespace VelocityCRM.Api.Responses;

public record ConvertToLeadResponse(Lead Lead, bool AlreadyExisted);
public record CreateLeadResponse(Lead Lead, bool IsDuplicate);
public record BulkUpdateResult(int Updated);
public record BulkAssignResult(int Assigned);
