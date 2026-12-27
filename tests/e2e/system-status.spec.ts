import { expect, test } from '@playwright/test';

test.describe('VATS ERP Phase 1 System Status E2E', () => {
  test('renders status screen with real API, PostgreSQL, and Worker health and triggers verification job', async ({
    page,
  }) => {
    await page.goto('/system-status');

    await expect(page.getByRole('heading', { name: 'VATS ERP' })).toBeVisible();
    await expect(page.getByText('Enterprise Resource Planning — VATS Group')).toBeVisible();

    // Wait for real API response to populate healthy statuses
    await expect(page.getByText('Operational')).toBeVisible();
    await expect(page.getByText('Migrations Up to Date')).toBeVisible({ timeout: 15000 });

    // Trigger manual refresh
    await page.getByRole('button', { name: 'Manual refresh' }).click();
    await expect(page.getByText('Migrations Up to Date')).toBeVisible();

    // Trigger Phase 1 verification job from the UI
    await page.getByRole('button', { name: 'Run Verification Job' }).click();
    await expect(page.getByText('Verification job queued')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Last Queued Job')).toBeVisible();
  });

  test('reflects backend outage accurately in UI when API fails and recovers on restore', async ({
    page,
  }) => {
    // Intercept /api/v1/system/status to simulate controlled backend outage
    let simulateOutage = true;
    await page.route('**/api/v1/system/status', async (route) => {
      if (simulateOutage) {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            success: false,
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: 'Simulated dependency outage',
              details: [],
            },
            meta: {
              requestId: 'e2e-outage-test',
              timestamp: new Date().toISOString(),
            },
          }),
        });
      } else {
        await route.continue();
      }
    });

    await page.goto('/system-status');
    await expect(page.getByText('Backend API Unreachable')).toBeVisible({ timeout: 10000 });

    // Restore service and click manual refresh
    simulateOutage = false;
    await page.getByRole('button', { name: 'Manual refresh' }).click();
    await expect(page.getByText('Backend API Unreachable')).toBeHidden({ timeout: 10000 });
    await expect(page.getByText('Migrations Up to Date')).toBeVisible();
  });
});
