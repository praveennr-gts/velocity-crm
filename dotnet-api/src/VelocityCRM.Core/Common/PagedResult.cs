namespace VelocityCRM.Core.Common;

public record PagedResult<T>(IEnumerable<T> Items, int Total, int From, int To);
