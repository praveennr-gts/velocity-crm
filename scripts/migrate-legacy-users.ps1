#!/usr/bin/env pwsh
# migrate-legacy-users.ps1
# Reads AppUser / AppUser_Contexts / AppUser_Context_Roles / AppUser_Features / Roles
# from legacy SQL Server (CRM_Staging) and produces a Postgres SQL import file,
# then uploads and applies it to the Velocity server.
#
# Run from Windows (PowerShell) -- needs access to both:
#   SQL Server  : 172.18.4.25  (CRM_Staging)
#   Linux server: 172.18.56.46 (via pscp/plink -- PuTTY required)
#
# Usage:
#   pwsh scripts/migrate-legacy-users.ps1
#   pwsh scripts/migrate-legacy-users.ps1 -DryRun    # generate SQL only, no upload
#   pwsh scripts/migrate-legacy-users.ps1 -UsersOnly # skip roles (already seeded)

param(
    [switch]$DryRun,
    [switch]$UsersOnly
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# ---- Config -----------------------------------------------------------------

$MSSQL_CONN  = 'Data Source=172.18.4.25;Initial Catalog=CRM_Staging;User Id=crm;Password=gabrielsmib;Connect Timeout=30'
$SERVER_IP   = '172.18.56.46'
$SERVER_USER = 'jeyam'
$SERVER_PASS = 'Jey@m@2026'
$PG_DB       = 'velocity'
$PG_USER     = 'postgres'
$PG_PASS     = 'postgres'
$PUTTY       = 'C:\Program Files\PuTTY'
$OUT_FILE    = "$env:TEMP\velocity_users_import.sql"

# ---- Helpers ----------------------------------------------------------------

function pg_str($v) {
    if ($null -eq $v -or $v -eq [DBNull]::Value) { return 'NULL' }
    $s = $v.ToString().Replace("'", "''")
    return "'$s'"
}

function pg_str_nn($v) {
    if ($null -eq $v -or $v -eq [DBNull]::Value) { return "''" }
    $s = $v.ToString().Replace("'", "''")
    return "'$s'"
}

function pg_bool($v) {
    if ($null -eq $v -or $v -eq [DBNull]::Value) { return 'NULL' }
    if ($v -eq 'Y' -or $v -eq $true -or $v -eq 1) { return 'TRUE' }
    return 'FALSE'
}

function pg_bool_bit($v) {
    if ($null -eq $v -or $v -eq [DBNull]::Value) { return 'FALSE' }
    if ($v -eq $true -or $v -eq 1) { return 'TRUE' }
    return 'FALSE'
}

function pg_ts($v) {
    if ($null -eq $v -or $v -eq [DBNull]::Value) { return 'NULL' }
    try { return "'" + ([datetime]$v).ToString('yyyy-MM-dd HH:mm:ss') + "'" }
    catch { return 'NULL' }
}

function pg_ts_nn($v) {
    if ($null -eq $v -or $v -eq [DBNull]::Value) { return 'now()' }
    try { return "'" + ([datetime]$v).ToString('yyyy-MM-dd HH:mm:ss') + "'" }
    catch { return 'now()' }
}

function pg_int($v) {
    if ($null -eq $v -or $v -eq [DBNull]::Value) { return 'NULL' }
    return $v.ToString()
}

function pg_decimal($v) {
    if ($null -eq $v -or $v -eq [DBNull]::Value) { return 'NULL' }
    return $v.ToString()
}

function new_uuid() { return [System.Guid]::NewGuid().ToString() }

# ---- Connect to SQL Server --------------------------------------------------

Write-Host ""
Write-Host ">>> Connecting to SQL Server (CRM_Staging)..." -ForegroundColor Cyan
$conn = New-Object System.Data.SqlClient.SqlConnection $MSSQL_CONN
$conn.Open()
Write-Host "    Connected." -ForegroundColor Green

function run_query($sql) {
    $cmd = $conn.CreateCommand()
    $cmd.CommandText = $sql
    $cmd.CommandTimeout = 120
    $reader = $cmd.ExecuteReader()
    $rows = [System.Collections.Generic.List[hashtable]]::new()
    while ($reader.Read()) {
        $row = @{}
        for ($i = 0; $i -lt $reader.FieldCount; $i++) {
            $row[$reader.GetName($i)] = if ($reader.IsDBNull($i)) { [DBNull]::Value } else { $reader.GetValue($i) }
        }
        $rows.Add($row)
    }
    $reader.Close()
    return $rows
}

# ---- Build SQL file ---------------------------------------------------------

Write-Host ">>> Building SQL import file..." -ForegroundColor Cyan
$lines = [System.Collections.Generic.List[string]]::new()

$lines.Add("-- Velocity CRM - legacy data migration")
$lines.Add("-- Generated : $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')")
$lines.Add("-- Source    : CRM_Staging @ 172.18.4.25")
$lines.Add("-- Target    : velocity @ localhost:5432")
$lines.Add("")
$lines.Add("BEGIN;")
$lines.Add("")

# ---- roles (all, including website-specific) --------------------------------
if (-not $UsersOnly) {
    Write-Host "  Reading Roles..." -ForegroundColor Gray
    $roles = run_query "SELECT IdRole, RoleName, IdWebsite, RoleLevel FROM Roles ORDER BY IdRole"
    $lines.Add("-- roles ($($roles.Count) rows)")
    foreach ($r in $roles) {
        $id      = pg_int $r['IdRole']
        $name    = pg_str $r['RoleName']
        $website = pg_int $r['IdWebsite']
        $level   = pg_int $r['RoleLevel']
        $lines.Add("INSERT INTO roles (id, name, id_website, role_level) VALUES ($id, $name, $website, $level) ON CONFLICT (id) DO NOTHING;")
    }
    $lines.Add("")
    Write-Host "    $($roles.Count) roles." -ForegroundColor Green
}

# ---- app_users --------------------------------------------------------------
Write-Host "  Reading AppUser..." -ForegroundColor Gray
$users = run_query @"
SELECT
    IdAppUser, Email, FirstName, LastName,
    Active, AuthorizeLoginAs, IsPasswordUpdated, DeactivatedDate,
    PrimaryPhone, PrimaryPhoneType, SecondaryPhone, SecondaryPhoneType,
    ContactMobile, ContactEmail, ContactWebsite, SecondaryEmail, ReplyToEmail,
    AgentTitle, AgentLogo, Bio, DomainName, AgentWebsiteUrl,
    AgentWebsiteLastPublishedDate, RealtorProfileUrl,
    FacebookUrl, TwitterUrl, LinkedInUrl, InstagramUrl,
    YoutubeUrl, VimeoUrl, PinterestUrl,
    IsDataLinkCompleted, LeadRoutingEnabled,
    FollowUpSMS, FollowUpEmail, FollowUpCalendar,
    IncludeMyListingInDailyLook, IncludeMyListingInDailyQuickLook,
    DoNotResendVerificationEmail, DoNotShowPrimaryServiceAreaModel,
    ConfluenceHelpEnabled, IsEmailSESVerfied, ExistingSESVerifiedEmail,
    SalesGoal, RentalsGoal, SalesCommissionGoal, RentalsCommissionGoal,
    StripeCustomerId, StripeDefaultPaymentMethodId,
    IdNotificationPreference, DateCreated, DateUpdated
FROM AppUser
ORDER BY IdAppUser
"@

# Build external_id to UUID map for FK resolution
$userUuidMap = @{}
foreach ($u in $users) {
    $userUuidMap[$u['IdAppUser'].ToString()] = new_uuid
}

$lines.Add("-- app_users ($($users.Count) rows)")
foreach ($u in $users) {
    $extId = $u['IdAppUser'].ToString()
    $uuid  = $userUuidMap[$extId]
    $lines.Add("INSERT INTO app_users (id, external_id, email, first_name, last_name, active, authorize_login_as, is_password_updated, deactivated_at, primary_phone, primary_phone_type, secondary_phone, secondary_phone_type, contact_mobile, contact_email, contact_website, secondary_email, reply_to_email, agent_title, agent_logo, bio, domain_name, agent_website_url, agent_website_last_published_at, realtor_profile_url, facebook_url, twitter_url, linkedin_url, instagram_url, youtube_url, vimeo_url, pinterest_url, is_data_link_completed, lead_routing_enabled, follow_up_sms, follow_up_email, follow_up_calendar, include_my_listing_in_daily_look, include_my_listing_in_daily_quick_look, do_not_resend_verification_email, do_not_show_primary_service_area_model, confluence_help_enabled, is_email_ses_verified, existing_ses_verified_email, sales_goal, rentals_goal, sales_commission_goal, rentals_commission_goal, stripe_customer_id, stripe_default_payment_method_id, id_notification_preference, created_at, updated_at) VALUES ('$uuid', '$extId', $(pg_str $u['Email']), $(pg_str_nn $u['FirstName']), $(pg_str_nn $u['LastName']), $(pg_bool $u['Active']), $(pg_bool_bit $u['AuthorizeLoginAs']), $(pg_bool_bit $u['IsPasswordUpdated']), $(pg_ts $u['DeactivatedDate']), $(pg_str $u['PrimaryPhone']), $(pg_int $u['PrimaryPhoneType']), $(pg_str $u['SecondaryPhone']), $(pg_int $u['SecondaryPhoneType']), $(pg_str $u['ContactMobile']), $(pg_str $u['ContactEmail']), $(pg_str $u['ContactWebsite']), $(pg_str $u['SecondaryEmail']), $(pg_str $u['ReplyToEmail']), $(pg_str $u['AgentTitle']), $(pg_str $u['AgentLogo']), $(pg_str $u['Bio']), $(pg_str $u['DomainName']), $(pg_str $u['AgentWebsiteUrl']), $(pg_ts $u['AgentWebsiteLastPublishedDate']), $(pg_str $u['RealtorProfileUrl']), $(pg_str $u['FacebookUrl']), $(pg_str $u['TwitterUrl']), $(pg_str $u['LinkedInUrl']), $(pg_str $u['InstagramUrl']), $(pg_str $u['YoutubeUrl']), $(pg_str $u['VimeoUrl']), $(pg_str $u['PinterestUrl']), $(pg_bool_bit $u['IsDataLinkCompleted']), $(pg_bool $u['LeadRoutingEnabled']), $(pg_bool_bit $u['FollowUpSMS']), $(pg_bool_bit $u['FollowUpEmail']), $(pg_bool_bit $u['FollowUpCalendar']), $(pg_bool_bit $u['IncludeMyListingInDailyLook']), $(pg_bool_bit $u['IncludeMyListingInDailyQuickLook']), $(pg_bool_bit $u['DoNotResendVerificationEmail']), $(pg_bool_bit $u['DoNotShowPrimaryServiceAreaModel']), $(pg_bool_bit $u['ConfluenceHelpEnabled']), $(pg_bool_bit $u['IsEmailSESVerfied']), $(pg_str $u['ExistingSESVerifiedEmail']), $(pg_decimal $u['SalesGoal']), $(pg_decimal $u['RentalsGoal']), $(pg_decimal $u['SalesCommissionGoal']), $(pg_decimal $u['RentalsCommissionGoal']), $(pg_str $u['StripeCustomerId']), $(pg_str $u['StripeDefaultPaymentMethodId']), $(pg_int $u['IdNotificationPreference']), $(pg_ts_nn $u['DateCreated']), $(pg_ts_nn $u['DateUpdated'])) ON CONFLICT DO NOTHING;")
}
$lines.Add("")
Write-Host "    $($users.Count) users." -ForegroundColor Green

# ---- app_user_contexts ------------------------------------------------------
Write-Host "  Reading AppUser_Contexts..." -ForegroundColor Gray
$contexts = run_query @"
SELECT IdAppUserContext, IdAppUser, IdAccountGroup, IdAccount,
       IdAgent, Name, IsDefault, IsActive, Dashboard,
       AccountHierarchy, RecordType
FROM AppUser_Contexts
ORDER BY IdAppUserContext
"@

$ctxUuidMap = @{}
foreach ($c in $contexts) {
    $ctxUuidMap[$c['IdAppUserContext'].ToString()] = new_uuid
}

$lines.Add("-- app_user_contexts ($($contexts.Count) rows)")
$skipped = 0
foreach ($c in $contexts) {
    $extCtxId  = $c['IdAppUserContext'].ToString()
    $uuid      = $ctxUuidMap[$extCtxId]
    $extUserId = $c['IdAppUser'].ToString()
    if (-not $ctxUuidMap.ContainsKey($extCtxId)) { $skipped++; continue }
    $lines.Add("INSERT INTO app_user_contexts (id, external_id, user_id, id_account_group, id_account, id_agent, name, is_default, is_active, dashboard, account_hierarchy, record_type) SELECT '$uuid', '$extCtxId', id, $(pg_int $c['IdAccountGroup']), $(pg_int $c['IdAccount']), $(pg_str $c['IdAgent']), $(pg_str_nn $c['Name']), $(pg_bool_bit $c['IsDefault']), $(pg_bool_bit $c['IsActive']), $(pg_str $c['Dashboard']), $(pg_str $c['AccountHierarchy']), $(pg_int $c['RecordType']) FROM app_users WHERE external_id = '$extUserId' ON CONFLICT DO NOTHING;")
}
$lines.Add("")
Write-Host "    $($contexts.Count) contexts ($skipped orphans skipped)." -ForegroundColor Green

# ---- app_user_context_roles -------------------------------------------------
Write-Host "  Reading AppUser_Context_Roles..." -ForegroundColor Gray
$ctxRoles = run_query "SELECT IdAppUserContext, IdRole FROM AppUser_Context_Roles"

$lines.Add("-- app_user_context_roles ($($ctxRoles.Count) rows)")
$skipped = 0
foreach ($r in $ctxRoles) {
    $extCtxId = $r['IdAppUserContext'].ToString()
    $roleId   = pg_int $r['IdRole']
    if (-not $ctxUuidMap.ContainsKey($extCtxId)) { $skipped++; continue }
    $lines.Add("INSERT INTO app_user_context_roles (user_context_id, role_id) SELECT id, $roleId FROM app_user_contexts WHERE external_id = '$extCtxId' ON CONFLICT DO NOTHING;")
}
$lines.Add("")
Write-Host "    $($ctxRoles.Count) context-role links ($skipped orphans skipped)." -ForegroundColor Green

# ---- app_user_features ------------------------------------------------------
Write-Host "  Reading AppUser_Features..." -ForegroundColor Gray
$features = run_query "SELECT IdAppUser, Features, UTCOffsetMinutes FROM AppUser_Features"

$lines.Add("-- app_user_features ($($features.Count) rows)")
$skipped = 0
foreach ($f in $features) {
    $extId    = $f['IdAppUser'].ToString()
    $userUuid = $userUuidMap[$extId]
    if (-not $userUuid) { $skipped++; continue }

    $rawJson = if ($f['Features'] -eq [DBNull]::Value -or [string]::IsNullOrWhiteSpace($f['Features'].ToString())) {
        '{}'
    } else {
        $f['Features'].ToString().Replace("'", "''")
    }
    $lines.Add("INSERT INTO app_user_features (user_id, features, utc_offset_minutes) SELECT id, '$rawJson'::jsonb, $(pg_int $f['UTCOffsetMinutes']) FROM app_users WHERE external_id = '$extId' ON CONFLICT DO NOTHING;")
}
$lines.Add("")
Write-Host "    $($features.Count) feature rows ($skipped orphans skipped)." -ForegroundColor Green

# ---- Footer -----------------------------------------------------------------
$lines.Add("COMMIT;")
$lines.Add("")
$lines.Add("SELECT 'app_users'             AS tbl, COUNT(*) AS rows FROM app_users;")
$lines.Add("SELECT 'app_user_contexts'     AS tbl, COUNT(*) AS rows FROM app_user_contexts;")
$lines.Add("SELECT 'app_user_context_roles'AS tbl, COUNT(*) AS rows FROM app_user_context_roles;")
$lines.Add("SELECT 'app_user_features'     AS tbl, COUNT(*) AS rows FROM app_user_features;")
$lines.Add("SELECT 'roles'                 AS tbl, COUNT(*) AS rows FROM roles;")

$conn.Close()

# Write SQL file (UTF-8 no BOM -- psql requires this)
[System.IO.File]::WriteAllLines($OUT_FILE, $lines, [System.Text.UTF8Encoding]::new($false))
$fileMb = [math]::Round((Get-Item $OUT_FILE).Length / 1MB, 1)
Write-Host ""
Write-Host ">>> SQL file written: $OUT_FILE ($fileMb MB)" -ForegroundColor Cyan

if ($DryRun) {
    Write-Host "    -DryRun: skipping upload. Review file at: $OUT_FILE" -ForegroundColor Yellow
    exit 0
}

# ---- Upload and apply -------------------------------------------------------
Write-Host ""
Write-Host ">>> Uploading to server..." -ForegroundColor Cyan
& "$PUTTY\pscp.exe" -pw $SERVER_PASS $OUT_FILE "${SERVER_USER}@${SERVER_IP}:/tmp/velocity_users_import.sql"

Write-Host ""
Write-Host ">>> Applying on server (may take a few minutes)..." -ForegroundColor Cyan
& "$PUTTY\plink.exe" -ssh -pw $SERVER_PASS "${SERVER_USER}@${SERVER_IP}" `
    "PGPASSWORD=$PG_PASS psql -U $PG_USER -d $PG_DB -f /tmp/velocity_users_import.sql 2>&1 | tail -20 && rm /tmp/velocity_users_import.sql"

Write-Host ""
Write-Host "================================================================" -ForegroundColor Green
Write-Host "  Migration complete." -ForegroundColor Green
Write-Host "================================================================" -ForegroundColor Green
