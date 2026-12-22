using System.Diagnostics;
using System.Text.Json;
using Npgsql;

var builder = WebApplication.CreateBuilder(new WebApplicationOptions
{
    Args = args,
    WebRootPath = Environment.GetEnvironmentVariable("LAB_WEB") ?? "wwwroot"
});
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = 4096);
var engine = Path.GetFullPath(builder.Configuration["LAB_ENGINE"] ?? "quantumbody");
if (!File.Exists(engine)) throw new FileNotFoundException("Set LAB_ENGINE to the native executable.");
await using var db = NpgsqlDataSource.Create(builder.Configuration["LAB_DB"]
    ?? throw new InvalidOperationException("Set LAB_DB to a PostgreSQL connection string."));
await using (var schema = db.CreateCommand("""
    CREATE TABLE IF NOT EXISTS qb_runs(
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        recorded timestamptz NOT NULL DEFAULT now(),
        metrics jsonb NOT NULL)
    """))
    await schema.ExecuteNonQueryAsync();

using var slots = new SemaphoreSlim(2);
var app = builder.Build();
app.UseExceptionHandler(error => error.Run(ctx => Results.Problem("Lab operation failed. Check service logs.").ExecuteAsync(ctx)));
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapGet("/", () => Results.Redirect("/lab/"));
app.MapGet("/api/runs", async (CancellationToken ct) =>
{
    await using var query = db.CreateCommand("""
        SELECT coalesce(json_agg(r), '[]')::text
        FROM (SELECT id, recorded, metrics FROM qb_runs ORDER BY id DESC LIMIT 20) r
        """);
    return Results.Text((string)(await query.ExecuteScalarAsync(ct))!, "application/json");
});

app.MapPost("/api/runs", async (RunSpec spec, CancellationToken ct) =>
{
    if (spec.Scene is not ("swarm" or "stack" or "drop") || spec.Workers is not (1 or 2 or 4))
        return Results.BadRequest("Expected swarm, stack or drop and 1, 2 or 4 workers.");
    if (!await slots.WaitAsync(0, ct)) return Results.StatusCode(429);
    try
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limit.CancelAfter(TimeSpan.FromSeconds(15));
        var result = await Simulation.Execute(engine, spec, limit.Token);
        await using var insert = db.CreateCommand("""
            INSERT INTO qb_runs(metrics) VALUES ($1::jsonb) RETURNING id
            """);
        insert.Parameters.AddWithValue(result.Metrics.GetRawText());
        var id = (long)(await insert.ExecuteScalarAsync(limit.Token))!;
        return Results.Created("/api/runs", new { id, result.Metrics, result.Replay });
    }
    catch (OperationCanceledException) when (!ct.IsCancellationRequested)
    {
        return Results.StatusCode(504);
    }
    finally { slots.Release(); }
});
await app.RunAsync();

record RunSpec(string Scene, int Workers, bool Persistent);

static class Simulation
{
    internal static async Task<(JsonElement Metrics, JsonElement Replay)> Execute(
        string engine, RunSpec spec, CancellationToken token)
    {
        var dir = Directory.CreateTempSubdirectory("qb-");
        try
        {
            var path = Path.Combine(dir.FullName, "poses.json");
            var start = new ProcessStartInfo(engine)
            {
                UseShellExecute = false, CreateNoWindow = true,
                RedirectStandardOutput = true, RedirectStandardError = true,
                ArgumentList = { "--scene", spec.Scene, "--workers", spec.Workers.ToString(),
                    "--count", "500", "--seed", "42", "--steps", "600",
                    "--record-every", "10", "--trajectory", path }
            };
            if (spec.Persistent) start.ArgumentList.Add("--persistent");
            using var child = Process.Start(start) ?? throw new InvalidOperationException();
            var output = child.StandardOutput.ReadToEndAsync();
            var errors = child.StandardError.ReadToEndAsync();
            try { await child.WaitForExitAsync(token); }
            catch (OperationCanceledException)
            {
                if (!child.HasExited) child.Kill(entireProcessTree: true);
                await child.WaitForExitAsync();
                throw;
            }
            if (child.ExitCode != 0) throw new InvalidOperationException(await errors);
            return (JsonSerializer.Deserialize<JsonElement>(await output),
                    JsonSerializer.Deserialize<JsonElement>(await File.ReadAllTextAsync(path, token)));
        }
        finally { dir.Delete(recursive: true); }
    }
}
