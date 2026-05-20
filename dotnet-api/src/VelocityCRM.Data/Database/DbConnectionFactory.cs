using System.Data;
using Npgsql;

namespace VelocityCRM.Data.Database;

public class DbConnectionFactory(string connectionString)
{
    public IDbConnection Create() => new NpgsqlConnection(connectionString);
}
