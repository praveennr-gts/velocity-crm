using System.Reflection;
using Dapper;
using Npgsql;

namespace VelocityCRM.Data.Migrations;

public class MigrationRunner(string connectionString)
{
    private static readonly Assembly Asm = typeof(MigrationRunner).Assembly;

    public async Task RunAsync()
    {
        await using var conn = new NpgsqlConnection(connectionString);
        await conn.OpenAsync();

        await EnsureMigrationsTableAsync(conn);

        var applied = (await conn.QueryAsync<string>(
            "SELECT version FROM public.schema_migrations")).ToHashSet();

        var pending = GetEmbeddedMigrations()
            .Where(m => !applied.Contains(m.Version))
            .OrderBy(m => m.Version)
            .ToList();

        if (pending.Count == 0)
        {
            Console.WriteLine("No pending migrations.");
            return;
        }

        foreach (var migration in pending)
        {
            Console.WriteLine($"  Applying {migration.Version}...");
            await conn.ExecuteAsync(migration.Sql);
            Console.WriteLine($"  OK: {migration.Version}");
        }

        Console.WriteLine($"Applied {pending.Count} migration(s).");
    }

    private static async Task EnsureMigrationsTableAsync(NpgsqlConnection conn)
    {
        await conn.ExecuteAsync("""
            CREATE TABLE IF NOT EXISTS public.schema_migrations (
                version     text        PRIMARY KEY,
                applied_at  timestamptz NOT NULL DEFAULT now(),
                description text
            )
            """);
    }

    private static IEnumerable<(string Version, string Sql)> GetEmbeddedMigrations()
    {
        var prefix = $"{Asm.GetName().Name}.Migrations.";
        return Asm.GetManifestResourceNames()
            .Where(n => n.StartsWith(prefix) && n.EndsWith(".sql"))
            .Select(n =>
            {
                using var stream = Asm.GetManifestResourceStream(n)!;
                using var reader = new StreamReader(stream);
                var version = n[prefix.Length..].Replace(".sql", "");
                return (Version: version, Sql: reader.ReadToEnd());
            });
    }
}
