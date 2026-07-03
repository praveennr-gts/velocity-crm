using Dapper;
using VelocityCRM.Core.PublishFlow;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.PublishFlow;

public class PublishFlowRepository(DbConnectionFactory db) : IPublishFlowRepository
{
    // ── Broker ────────────────────────────────────────────────────────────────

    public async Task<BrokerPublishStatusDto> GetBrokerPublishStatusAsync(Guid orgId)
    {
        using var conn = db.Create();

        var lastPublish = await conn.ExecuteScalarAsync<DateTimeOffset?>("""
            SELECT published_at
            FROM   website_studio.broker_publish_log
            WHERE  org_id = @OrgId
            ORDER  BY published_at DESC
            LIMIT  1
            """, new { OrgId = orgId });

        var lastLaunch = await conn.ExecuteScalarAsync<DateTimeOffset?>("""
            SELECT launched_at
            FROM   website_studio.broker_launch_log
            WHERE  org_id = @OrgId
            ORDER  BY launched_at DESC
            LIMIT  1
            """, new { OrgId = orgId });

        var trial = await conn.QueryFirstOrDefaultAsync<(bool IsPaymentCompleted, DateTimeOffset TrialEndAt)>("""
            SELECT is_payment_completed AS IsPaymentCompleted,
                   trial_end_at        AS TrialEndAt
            FROM   website_studio.broker_trial_periods
            WHERE  org_id = @OrgId
            ORDER  BY created_at DESC
            LIMIT  1
            """, new { OrgId = orgId });

        var domainName = await conn.ExecuteScalarAsync<string?>("""
            SELECT domain_name
            FROM   website_studio.broker_domain_settings
            WHERE  org_id = @OrgId
            """, new { OrgId = orgId });

        var hasChanged = await conn.ExecuteScalarAsync<bool>("""
            SELECT EXISTS (
                SELECT 1
                FROM   website_studio.change_log
                WHERE  website_type = 'broker'
                  AND  org_id       = @OrgId
                  AND  is_published = false
            )
            """, new { OrgId = orgId });

        var purchaseEnabled = !trial.IsPaymentCompleted && DateTimeOffset.UtcNow >= trial.TrialEndAt;
        var launchEnabled   = trial.IsPaymentCompleted && !string.IsNullOrEmpty(domainName) && lastLaunch is null;

        return new BrokerPublishStatusDto(
            PublishEnabled:         true,
            PurchaseEnabled:        purchaseEnabled,
            LaunchEnabled:          launchEnabled,
            HasChangedSincePublish: hasChanged,
            LastPublishDate:        lastPublish,
            LastLaunchDate:         lastLaunch);
    }

    public async Task RecordBrokerPublishAsync(Guid orgId)
    {
        using var conn = db.Create();

        await conn.ExecuteAsync("""
            INSERT INTO website_studio.broker_publish_log (org_id)
            VALUES (@OrgId)
            """, new { OrgId = orgId });

        await conn.ExecuteAsync("""
            UPDATE website_studio.change_log
            SET    is_published = true
            WHERE  website_type = 'broker'
              AND  org_id       = @OrgId
              AND  is_published = false
            """, new { OrgId = orgId });
    }

    public async Task RecordBrokerLaunchAsync(Guid orgId)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.broker_launch_log (org_id)
            VALUES (@OrgId)
            """, new { OrgId = orgId });
    }

    public async Task<BrokerLaunchInfoDto> GetBrokerLaunchInfoAsync(Guid orgId)
    {
        using var conn = db.Create();
        var agentCount = await conn.ExecuteScalarAsync<int>("""
            SELECT COUNT(*)
            FROM   website_studio.agent_activations
            WHERE  org_id    = @OrgId
              AND  is_active = true
            """, new { OrgId = orgId });

        return new BrokerLaunchInfoDto(AgentCount: agentCount, MlsCount: 0);
    }

    public async Task<BrokerTrialPeriodDto?> GetBrokerTrialPeriodAsync(Guid orgId)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<BrokerTrialPeriodDto>("""
            SELECT id                   AS "Id",
                   org_id               AS "OrgId",
                   app_user_id          AS "AppUserId",
                   trial_start_at       AS "TrialStartAt",
                   trial_end_at         AS "TrialEndAt",
                   is_payment_completed AS "IsPaymentCompleted",
                   is_website_visited   AS "IsWebsiteVisited",
                   created_at           AS "CreatedAt"
            FROM   website_studio.broker_trial_periods
            WHERE  org_id = @OrgId
            ORDER  BY created_at DESC
            LIMIT  1
            """, new { OrgId = orgId });
    }

    public async Task SaveBrokerTrialPeriodAsync(Guid orgId, Guid appUserId, SaveBrokerTrialPeriodRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.broker_trial_periods
                (org_id, app_user_id, trial_start_at, trial_end_at, is_payment_completed, is_website_visited)
            VALUES
                (@OrgId, @AppUserId, @TrialStartAt, @TrialEndAt, @IsPaymentCompleted, @IsWebsiteVisited)
            """, new
        {
            OrgId              = orgId,
            AppUserId          = appUserId,
            req.TrialStartAt,
            req.TrialEndAt,
            req.IsPaymentCompleted,
            req.IsWebsiteVisited
        });
    }

    // ── Agent ─────────────────────────────────────────────────────────────────

    public async Task<AgentPublishStatusDto> GetAgentPublishStatusAsync(Guid appUserId)
    {
        using var conn = db.Create();

        var isActivated = await conn.ExecuteScalarAsync<bool>("""
            SELECT EXISTS (
                SELECT 1
                FROM   website_studio.agent_activations
                WHERE  app_user_id = @AppUserId
                  AND  is_active   = true
            )
            """, new { AppUserId = appUserId });

        var lastPublish = await conn.ExecuteScalarAsync<DateTimeOffset?>("""
            SELECT published_at
            FROM   website_studio.agent_publish_log
            WHERE  app_user_id = @AppUserId
            ORDER  BY published_at DESC
            LIMIT  1
            """, new { AppUserId = appUserId });

        var hasChanged = await conn.ExecuteScalarAsync<bool>("""
            SELECT EXISTS (
                SELECT 1
                FROM   website_studio.change_log
                WHERE  website_type = 'agent'
                  AND  app_user_id  = @AppUserId
                  AND  is_published = false
            )
            """, new { AppUserId = appUserId });

        return new AgentPublishStatusDto(
            SaveEnabled:            true,
            PublishEnabled:         isActivated,
            HasChangedSincePublish: hasChanged,
            LastPublishDate:        lastPublish);
    }

    public async Task RecordAgentPublishAsync(Guid appUserId, Guid orgId, string? agentExternalId)
    {
        using var conn = db.Create();

        await conn.ExecuteAsync("""
            INSERT INTO website_studio.agent_publish_log
                (org_id, app_user_id, agent_external_id, is_synced)
            VALUES
                (@OrgId, @AppUserId, @AgentExternalId, false)
            """, new
        {
            OrgId           = orgId,
            AppUserId       = appUserId,
            AgentExternalId = agentExternalId
        });

        await conn.ExecuteAsync("""
            UPDATE website_studio.change_log
            SET    is_published = true
            WHERE  website_type = 'agent'
              AND  app_user_id  = @AppUserId
              AND  is_published = false
            """, new { AppUserId = appUserId });
    }
}
