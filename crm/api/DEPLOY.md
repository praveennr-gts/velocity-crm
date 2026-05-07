# Velocity CRM API — AWS Deploy Runbook

Self-contained instructions for deploying the API to AWS. Targets ECS Fargate behind an ALB, with the database in RDS (see `db/DEPLOY.md`).

## Architecture

```
Internet
   │
   ▼
CloudFront ──► S3 (static frontend, web/)         ◄── separate deploy
   │
   ▼
Application Load Balancer (HTTPS, ACM cert)
   │
   ▼
ECS Fargate Service (velocity-crm-api)
   │  ├─ Task 1
   │  ├─ Task 2
   │  └─ Task N (auto-scaled by CPU/req-count)
   │
   ▼
RDS Proxy ──► RDS Postgres 16 (Multi-AZ)
```

## One-time AWS setup

### 1. ECR repository for the image

```bash
aws ecr create-repository --repository-name velocity-crm-api --region us-east-1
```

Note the repository URI (e.g. `123456789012.dkr.ecr.us-east-1.amazonaws.com/velocity-crm-api`).

### 2. Secrets Manager entries

Store the database connection string and JWT config there, never in task definitions:

```bash
aws secretsmanager create-secret --name velocity-crm/api/DATABASE_URL \
  --secret-string 'postgres://app:PASSWORD@PROXY-ENDPOINT:5432/velocity'

aws secretsmanager create-secret --name velocity-crm/api/JWT_JWKS_URL \
  --secret-string 'https://auth.your-platform.example/.well-known/jwks.json'

aws secretsmanager create-secret --name velocity-crm/api/JWT_ISSUER \
  --secret-string 'https://auth.your-platform.example'
```

### 3. ECS cluster + task execution role

Standard Fargate cluster (`velocity-crm`). The task role needs:
- `secretsmanager:GetSecretValue` on the three secrets above.
- `logs:CreateLogStream`, `logs:PutLogEvents` for CloudWatch Logs.

The task itself doesn't need DB IAM auth (we use Postgres password via Secrets Manager).

### 4. RDS Proxy

In front of the Postgres instance. The proxy endpoint is what the API connects to. This is required at scale — Postgres `max_connections` becomes a bottleneck without it once you cross a few thousand concurrent users.

### 5. ALB target group + listener

Target group health check:
- Protocol: HTTP, Port: 3000, Path: `/health`, Healthy threshold: 2, Interval: 30s.

Listener on 443 with ACM certificate, default action: forward to the target group.

## Build + push

```bash
# Authenticate Docker to ECR
aws ecr get-login-password --region us-east-1 \
  | docker login --username AWS --password-stdin 123456789012.dkr.ecr.us-east-1.amazonaws.com

# Build and tag
cd api
docker build -t velocity-crm-api:$(git rev-parse --short HEAD) .
docker tag velocity-crm-api:$(git rev-parse --short HEAD) \
  123456789012.dkr.ecr.us-east-1.amazonaws.com/velocity-crm-api:$(git rev-parse --short HEAD)
docker tag velocity-crm-api:$(git rev-parse --short HEAD) \
  123456789012.dkr.ecr.us-east-1.amazonaws.com/velocity-crm-api:latest

# Push
docker push 123456789012.dkr.ecr.us-east-1.amazonaws.com/velocity-crm-api:$(git rev-parse --short HEAD)
docker push 123456789012.dkr.ecr.us-east-1.amazonaws.com/velocity-crm-api:latest
```

## Task definition (skeleton)

```json
{
  "family": "velocity-crm-api",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "512",
  "memory": "1024",
  "executionRoleArn": "arn:aws:iam::ACCOUNT:role/ecsTaskExecutionRole",
  "taskRoleArn": "arn:aws:iam::ACCOUNT:role/velocity-crm-api-task",
  "containerDefinitions": [
    {
      "name": "api",
      "image": "ACCOUNT.dkr.ecr.REGION.amazonaws.com/velocity-crm-api:latest",
      "essential": true,
      "portMappings": [{ "containerPort": 3000, "protocol": "tcp" }],
      "environment": [
        { "name": "PORT", "value": "3000" },
        { "name": "LOG_LEVEL", "value": "info" },
        { "name": "JWT_AUDIENCE", "value": "velocity-crm" },
        { "name": "CORS_ORIGINS", "value": "https://velocity.gabriels.net" }
      ],
      "secrets": [
        { "name": "DATABASE_URL", "valueFrom": "arn:aws:secretsmanager:REGION:ACCOUNT:secret:velocity-crm/api/DATABASE_URL" },
        { "name": "JWT_JWKS_URL", "valueFrom": "arn:aws:secretsmanager:REGION:ACCOUNT:secret:velocity-crm/api/JWT_JWKS_URL" },
        { "name": "JWT_ISSUER",   "valueFrom": "arn:aws:secretsmanager:REGION:ACCOUNT:secret:velocity-crm/api/JWT_ISSUER" }
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/velocity-crm-api",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "api"
        }
      },
      "healthCheck": {
        "command": ["CMD-SHELL", "wget --quiet --tries=1 --spider http://localhost:3000/health || exit 1"],
        "interval": 30,
        "timeout": 5,
        "retries": 3,
        "startPeriod": 10
      }
    }
  ]
}
```

## Service definition

- **Launch type:** FARGATE
- **Desired count:** start at 2 for HA, auto-scale 2–20 based on average CPU > 60%.
- **Subnets:** private subnets across 2+ AZs.
- **Security group:** inbound 3000/tcp from the ALB SG only. Outbound 5432/tcp to the RDS Proxy SG, 443 to anywhere (for JWKS fetches).
- **Health check grace period:** 30s.

## Deploys

Standard rolling update via:
```bash
aws ecs update-service \
  --cluster velocity-crm \
  --service velocity-crm-api \
  --force-new-deployment
```

Or via task-definition revision when env/image changes.

## Observability

- **Logs:** CloudWatch Logs group `/ecs/velocity-crm-api`. JSON, parseable with Logs Insights.
- **Metrics:** ECS Service CPU/memory + ALB request counts in CloudWatch by default.
- **Traces (later):** add OpenTelemetry SDK; export to ADOT collector or Datadog.

## Rollback

ECS keeps the previous task definition revision. Roll back with:
```bash
aws ecs update-service --cluster velocity-crm --service velocity-crm-api \
  --task-definition velocity-crm-api:PREVIOUS_REV
```

The ALB drains old tasks gracefully.

## Hand-off checklist

- [ ] ECR repository exists, image pushed and tagged.
- [ ] Secrets Manager entries populated.
- [ ] Task and execution roles created with the right permissions.
- [ ] RDS Proxy provisioned in front of the RDS instance.
- [ ] ALB + target group + ACM certificate in place.
- [ ] Service auto-scaling policy configured.
- [ ] CloudWatch alarms on 5xx rate, target health, CPU.
- [ ] Frontend `VITE_API_URL` (or equivalent) points at the ALB hostname.
