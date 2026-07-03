using System.Security.Claims;
using System.Text;
using Dapper;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.IdentityModel.Tokens;
using VelocityCRM.Core.Activities;
using VelocityCRM.Core.Auth;
using VelocityCRM.Core.Listings;
using VelocityCRM.Data.Listings;
using VelocityCRM.Core.Campaigns;
using VelocityCRM.Core.Contacts;
using VelocityCRM.Core.Email;
using VelocityCRM.Core.Teams;
using VelocityCRM.Core.Deals;
using VelocityCRM.Core.Leads;
using VelocityCRM.Core.Tasks;
using VelocityCRM.Data.Activities;
using VelocityCRM.Data.Auth;
using VelocityCRM.Data.Campaigns;
using VelocityCRM.Data.Common;
using VelocityCRM.Data.Email;
using VelocityCRM.Data.Contacts;
using VelocityCRM.Data.Teams;
using VelocityCRM.Data.Deals;
using VelocityCRM.Data.Leads;
using Microsoft.AspNetCore.Authorization;
using VelocityCRM.Api.Auth;
using VelocityCRM.Data.Migrations;
using VelocityCRM.Data.Tasks;
using VelocityCRM.Core.WebsiteStudio;
using VelocityCRM.Data.WebsiteStudio;
using VelocityCRM.Core.Payments;
using VelocityCRM.Data.Payments;
using VelocityCRM.Core.AgentWebsite;
using VelocityCRM.Data.AgentWebsite;
using VelocityCRM.Core.Users;
using VelocityCRM.Data.Users;
using VelocityCRM.Core.HomepageTemplates;
using VelocityCRM.Data.HomepageTemplates;
using VelocityCRM.Core.Navigation;
using VelocityCRM.Data.Navigation;
using VelocityCRM.Core.StyleColors;
using VelocityCRM.Data.StyleColors;
using VelocityCRM.Core.SeoGoogle;
using VelocityCRM.Data.SeoGoogle;
using VelocityCRM.Core.DomainSsl;
using VelocityCRM.Data.DomainSsl;
using VelocityCRM.Core.CustomPages;
using VelocityCRM.Data.CustomPages;
using VelocityCRM.Core.TestimonialsPress;
using VelocityCRM.Data.TestimonialsPress;
using VelocityCRM.Core.HomepageDesigner;
using VelocityCRM.Data.HomepageDesigner;
using VelocityCRM.Core.PublishFlow;
using VelocityCRM.Data.PublishFlow;

DefaultTypeMap.MatchNamesWithUnderscores = true;

// Dapper doesn't handle DateOnly / DateOnly? natively — register handlers.
SqlMapper.AddTypeHandler(new DateOnlyHandler());
SqlMapper.AddTypeHandler(new NullableDateOnlyHandler());

// Dapper doesn't map PostgreSQL text[] → string[] automatically via the
// generic reader path. Register a handler so RETURNING * on email_outbox
// (cc, bcc columns) maps correctly.
SqlMapper.AddTypeHandler(new StringArrayHandler());

// ─── Migrate-only mode ────────────────────────────────────────────────────────────────────────────
// Used by deploy scripts: dotnet VelocityCRM.Api.dll --migrate-only
if (args.Contains("--migrate-only"))
{
    var connStr = Environment.GetEnvironmentVariable("ConnectionStrings__Velocity")
        ?? new ConfigurationBuilder()
               .AddJsonFile("appsettings.json", optional: true)
               .AddJsonFile($"appsettings.{Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT") ?? "Production"}.json", optional: true)
               .AddEnvironmentVariables()
               .Build()
               .GetConnectionString("Velocity")
        ?? throw new InvalidOperationException("ConnectionStrings:Velocity is required");

    Console.WriteLine("Running migrations...");
    await new MigrationRunner(connStr).RunAsync();
    Console.WriteLine("Done.");
    return;
}

// ─── Normal startup ───────────────────────────────────────────────────────────────────────────────

var builder = WebApplication.CreateBuilder(args);

builder.Host.UseWindowsService();   // no-op on Linux
builder.Host.UseSystemd();          // no-op on Windows

// ─── Configuration ────────────────────────────────────────────────────────────────────────────

var jwtSection  = builder.Configuration.GetSection("Jwt");
var authSection = builder.Configuration.GetSection("Auth");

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
    AccessTokenLifetime        = jwtOptions.AccessTokenLifetime,
    RefreshTokenLifetime       = TimeSpan.FromDays(
        double.Parse(jwtSection["RefreshTokenLifetimeDays"] ?? "30")),
    PasswordResetTokenLifetime = TimeSpan.FromMinutes(
        double.Parse(authSection["PasswordResetTokenLifetimeMinutes"] ?? "60")),
    InviteTokenLifetime        = TimeSpan.FromDays(
        double.Parse(authSection["InviteTokenLifetimeDays"] ?? "7")),
    VerificationTokenLifetime  = TimeSpan.FromHours(
        double.Parse(authSection["VerificationTokenLifetimeHours"] ?? "24")),
    AppBaseUrl                 = authSection["AppBaseUrl"] ?? "http://localhost:5000"
};

var connectionString = builder.Configuration.GetConnectionString("Velocity")
    ?? throw new InvalidOperationException("ConnectionStrings:Velocity is required");

var corsOrigins = builder.Configuration["Cors:AllowedOrigins"]
    ?.Split(',', StringSplitOptions.RemoveEmptyEntries)
    ?? ["http://localhost:3000", "http://localhost:5173"];

// ─── Services ─────────────────────────────────────────────────────────────────────────────────

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new() { Title = "Velocity CRM API", Version = "v1" });

    c.AddSecurityDefinition("Bearer", new Microsoft.OpenApi.OpenApiSecurityScheme
    {
        Name         = "Authorization",
        Type         = Microsoft.OpenApi.SecuritySchemeType.Http,
        Scheme       = "bearer",
        BearerFormat = "JWT",
        In           = Microsoft.OpenApi.ParameterLocation.Header,
        Description  = "Enter your access token. Obtain one via POST /api/auth/login."
    });

    c.AddSecurityRequirement(_ => new Microsoft.OpenApi.OpenApiSecurityRequirement
    {
        {
            new Microsoft.OpenApi.OpenApiSecuritySchemeReference("Bearer"),
            new List<string>()
        }
    });

    var xmlFile = $"{System.Reflection.Assembly.GetExecutingAssembly().GetName().Name}.xml";
    var xmlPath = Path.Combine(AppContext.BaseDirectory, xmlFile);
    if (File.Exists(xmlPath))
        c.IncludeXmlComments(xmlPath);
});

builder.Services.AddCors(options =>
{
    options.AddPolicy("VelocityReact", policy =>
        policy.WithOrigins(corsOrigins)
              .AllowAnyMethod()
              .AllowAnyHeader()
              .AllowCredentials());
});

builder.Services.AddRateLimiter(options =>
{
    // 10 attempts per minute on sensitive auth endpoints (login, forgot-password)
    options.AddFixedWindowLimiter("auth-sensitive", opt =>
    {
        opt.PermitLimit  = 10;
        opt.Window       = TimeSpan.FromMinutes(1);
        opt.QueueLimit   = 0;
    });
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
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
            ClockSkew                = TimeSpan.FromSeconds(30),
            RoleClaimType            = "role"
        };
    });

builder.Services.AddAuthorization(options =>
{
    // Additive: owner satisfies admin check; owner+admin satisfy manager check.
    options.AddPolicy("RequireAdmin",   p => p.RequireRole("owner", "admin"));
    options.AddPolicy("RequireManager", p => p.RequireRole("owner", "admin", "manager"));
});

// Permission-based gating: reads "permission" multi-value claims embedded in the JWT
// at login/refresh time by AuthService.IssueTokenPairAsync.
// Consumed by [RequirePermission("key")] on controller actions.
builder.Services.AddSingleton<IAuthorizationHandler, PermissionHandler>();

builder.Services.AddSingleton(new DbConnectionFactory(connectionString));

var legacyConnStr = builder.Configuration["LegacyDb:ConnectionString"]
    ?? throw new InvalidOperationException("LegacyDb:ConnectionString is required");
builder.Services.AddSingleton(new LegacyDbConnectionFactory(legacyConnStr));
builder.Services.AddScoped<IWebsiteStudioRepository, WebsiteStudioRepository>();
builder.Services.AddScoped<ICredentialRepository, CredentialRepository>();
builder.Services.AddScoped<IPlatformStaffRepository, PlatformStaffRepository>();
builder.Services.AddScoped<IPermissionRepository, PermissionRepository>();
builder.Services.AddScoped<ITokenRepository, TokenRepository>();
builder.Services.AddScoped<IContactRepository, ContactRepository>();
builder.Services.AddScoped<ILeadRepository, LeadRepository>();
builder.Services.AddScoped<IContactService, ContactService>();
builder.Services.AddScoped<IContactMailService, ContactMailService>();
builder.Services.AddScoped<ILeadService, LeadService>();
builder.Services.AddScoped<IActivityRepository, ActivityRepository>();
builder.Services.AddScoped<ITaskRepository, TaskRepository>();
builder.Services.AddScoped<IDealRepository, DealRepository>();
builder.Services.AddScoped<ICampaignRepository, CampaignRepository>();
builder.Services.AddScoped<IEmailOutboxRepository, EmailOutboxRepository>();
builder.Services.AddScoped<IEmailSignatureRepository, EmailSignatureRepository>();
builder.Services.AddScoped<ITeamRepository, TeamRepository>();
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<IUserContextRepository, UserContextRepository>();
builder.Services.AddHttpClient<ListingsSearchService>();
builder.Services.AddScoped<IListingsSearchService, ListingsSearchService>();
builder.Services.AddScoped<IListingCrmRepository, ListingCrmRepository>();
builder.Services.AddScoped<VelocityCRM.Data.Location.LocationService>();

builder.Services.AddSingleton(jwtOptions);
builder.Services.AddSingleton(authOptions);
builder.Services.AddScoped<ITokenService, TokenService>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IEmailService, MailerQueueEmailService>();
builder.Services.AddScoped<IStripeService, StripeService>();
builder.Services.AddScoped<IAgentWebsiteRepository, AgentWebsiteRepository>();
builder.Services.AddScoped<IHomepageTemplateRepository, HomepageTemplateRepository>();
builder.Services.AddScoped<INavigationRepository, NavigationRepository>();
builder.Services.AddScoped<IStyleColorsRepository, StyleColorsRepository>();
builder.Services.AddScoped<ISeoGoogleRepository, SeoGoogleRepository>();
builder.Services.AddScoped<IDomainSslRepository, DomainSslRepository>();
builder.Services.AddScoped<ICustomPagesRepository, CustomPagesRepository>();
builder.Services.AddScoped<ITestimonialsPressRepository, TestimonialsPressRepository>();
builder.Services.AddScoped<IHomepageDesignerRepository, HomepageDesignerRepository>();
builder.Services.AddScoped<IPublishFlowRepository, PublishFlowRepository>();

// ─── Middleware pipeline ────────────────────────────────────────────────────────────────────

var app = builder.Build();

app.UseSwagger();
app.UseSwaggerUI(c =>
{
    c.SwaggerEndpoint("/swagger/v1/swagger.json", "Velocity CRM API v1");
    c.DisplayRequestDuration();
});

app.MapGet("/health", () => new { status = "ok", utc = DateTime.UtcNow });

app.UseHttpsRedirection();
app.UseCors("VelocityReact");
app.UseAuthentication();

// Development-only: accept X-Dev-Org-Id / X-Dev-Agent-Id headers as auth substitute.
// Mirrors the Fastify API's dev-header support so the frontend can call both APIs
// during development without a full JWT login flow.
if (app.Environment.IsDevelopment())
{
    app.Use(async (ctx, next) =>
    {
        var orgId   = ctx.Request.Headers["X-Dev-Org-Id"].FirstOrDefault();
        var agentId = ctx.Request.Headers["X-Dev-Agent-Id"].FirstOrDefault();
        if (!string.IsNullOrEmpty(orgId) && !string.IsNullOrEmpty(agentId))
        {
            var claims   = new[] { new Claim("org_id", orgId), new Claim(ClaimTypes.NameIdentifier, agentId) };
            var identity = new ClaimsIdentity(claims, "DevHeader");
            ctx.User     = new ClaimsPrincipal(identity);
        }
        await next(ctx);
    });
}

app.UseAuthorization();
app.UseRateLimiter();
app.MapControllers();

app.Run();

// ── Dapper DateOnly type handlers (must be after app.Run() in top-level program) ──
class DateOnlyHandler : SqlMapper.TypeHandler<DateOnly>
{
    public override void SetValue(System.Data.IDbDataParameter p, DateOnly v)
        => p.Value = v.ToDateTime(TimeOnly.MinValue);
    public override DateOnly Parse(object v)
        => v is DateOnly d ? d : DateOnly.FromDateTime(Convert.ToDateTime(v));
}
class NullableDateOnlyHandler : SqlMapper.TypeHandler<DateOnly?>
{
    public override void SetValue(System.Data.IDbDataParameter p, DateOnly? v)
        => p.Value = v.HasValue ? v.Value.ToDateTime(TimeOnly.MinValue) : DBNull.Value;
    public override DateOnly? Parse(object v)
        => v == null || v == DBNull.Value ? null : v is DateOnly nd ? nd : DateOnly.FromDateTime(Convert.ToDateTime(v));
}
class StringArrayHandler : SqlMapper.TypeHandler<string[]>
{
    public override void SetValue(System.Data.IDbDataParameter p, string[]? v)
        => p.Value = v ?? Array.Empty<string>();
    public override string[] Parse(object v)
        => v is string[] arr ? arr : Array.Empty<string>();
}
