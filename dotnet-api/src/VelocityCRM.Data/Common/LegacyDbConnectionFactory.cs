using System.Data;
using Microsoft.Data.SqlClient;

namespace VelocityCRM.Data.Common;

public class LegacyDbConnectionFactory(string connectionString)
{
    public IDbConnection Create() => new SqlConnection(connectionString);
}
