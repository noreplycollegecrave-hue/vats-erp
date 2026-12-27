# Initial Administrator Bootstrap & Dev Fixtures

## Provisioning First Company Administrator

```bash
pnpm auth:bootstrap-admin \
  --company DEV-CO-A \
  --name "Plant Admin" \
  --email "admin@vatsgroup.co.in" \
  --employee-id "EMP-ADMIN-01" \
  --role SUPER_ADMIN
```

- Never accepts passwords on CLI arguments.
- Generates a single-use `/activate-account?token=...` link (24h expiry) and enforces MFA setup.

## Development Auth Fixtures

```bash
pnpm auth:seed:dev
```

- Blocked when `NODE_ENV=production`.
- Seeds synthetic credentials and employee IDs (`EMP-A-001`, `EMP-B-001`, `EMP-B-MULTI`) for local development and Playwright E2E tests.
