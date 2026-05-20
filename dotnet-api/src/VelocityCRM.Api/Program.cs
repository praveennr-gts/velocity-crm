using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using VelocityCRM.Core.Interfaces;
using VelocityCRM.Core.Services;
using VelocityCRM.Data.Database;
using VelocityCRM.Data.Repositories;

var builder = WebApplication.CreateBuilder(args);

// ─── Configuration ────────────────────────────────────────────────────────────

var jwtSection = builder.Configuration.GetSection("Jwt");
var jwtOptions = new JwtOptions
{
    Secret   = jwtSection["Secret"]   ?? throw new InvalidOperationException("Jwt:Secret is required"),
    Issuer   = jwtSection["Issuer"]   ?? "velocity-crm",
    Audience = jwtSection["Audience"] ?? "velocity-crm",
    AccessTokenLifetime = TimeSpan.FromMinutes(
        double.Parse(jwtSection["AccessTokenLifetimeMinutes"] ?? "15"))
};

var authOptions = new AuthOptions
{
    AccessTokenLifetime  = jwtOptions.AccessTokenLifetime,
    RefreshTokenLifetime = TimeSpan.FromDays(
        double.Parse(jwtSection["RefreshTokenLifetimeDays"] ?? "30"))
};

var connectionString = builder.Configuration.GetConnectionString("Velocity")
    ?? throw new InvalidOperationException("ConnectionStrings:Velocity is required");

// ─── Services ─────────────────────────────────────────────────────────────────

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new() { Title = "Velocity CRM API", Version = "v1" });
});

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer           = true,
            ValidateAudience         = true,
            ValidateLifetime         = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer              = jwtOptions.Issuer,
            ValidAudience            = jwtOptions.Audience,
            IssuerSigningKey         = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(jwtOptions.Secret)),
            ClockSkew                = TimeSpan.FromSeconds(30)
        };
    });

builder.Services.AddAuthorization();

// Data layer
builder.Services.AddSingleton(new DbConnectionFactory(connectionString));
builder.Services.AddScoped<ICredentialRepository, CredentialRepository>();
builder.Services.AddScoped<ITokenRepository, TokenRepository>();

// Core services
builder.Services.AddSingleton(jwtOptions);
builder.Services.AddSingleton(authOptions);
builder.Services.AddScoped<ITokenService, TokenService>();
builder.Services.AddScoped<IAuthService, AuthService>();

// ─── Middleware pipeline ──────────────────────────────────────────────────────

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseHttpsRedirection();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

app.Run();
