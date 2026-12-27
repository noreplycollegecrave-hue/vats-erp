import { expect, test } from '@playwright/test';

const DEV_PASSWORD = 'vats-dev-operator-passphrase-2026';

test.describe('Phase 2 Authentication E2E Flows', () => {
  test('Employee signs in with Employee ID, views dashboard & security settings, and signs out', async ({
    page,
  }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();

    await page.getByLabel(/Company Code/i).fill('DEV-CO-A');
    await page.getByLabel(/Employee ID or Official Email/i).fill('EMP-A-001');
    await page.getByLabel('Password', { exact: true }).fill(DEV_PASSWORD);

    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
    await expect(page.getByText('Synthetic Operator A')).toBeVisible();
    await expect(page.getByText('DEV-CO-A').first()).toBeVisible();

    await page.getByRole('link', { name: 'Security', exact: true }).click();
    await expect(page).toHaveURL(/\/settings\/security/);
    await expect(page.getByRole('heading', { name: 'Account Security' })).toBeVisible();

    await page.getByRole('button', { name: 'Sign Out' }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });

  test('Multi-company user selects Company A, switches to Company B, and revokes another browser session', async ({
    browser,
  }) => {
    const context1 = await browser.newContext();
    const context2 = await browser.newContext();
    const page1 = await context1.newPage();
    const page2 = await context2.newPage();

    try {
      // Browser 1 signs in with multi-company email
      await page1.goto('/login');
      await page1.getByLabel(/Employee ID or Official Email/i).fill('dev.operator.a@example.test');
      await page1.getByLabel('Password', { exact: true }).fill(DEV_PASSWORD);
      await page1.getByRole('button', { name: 'Sign In' }).click();

      await expect(page1).toHaveURL(/\/select-company/, { timeout: 15000 });
      await page1.getByRole('button', { name: /Development Company A/i }).click();
      await expect(page1).toHaveURL(/\/dashboard/, { timeout: 15000 });
      await expect(page1.getByText('DEV-CO-A').first()).toBeVisible();

      // Switch to Company B
      await page1.getByRole('link', { name: 'Switch Company' }).click();
      await expect(page1).toHaveURL(/\/select-company/);
      await page1.getByRole('button', { name: /Development Company B/i }).click();
      await expect(page1).toHaveURL(/\/dashboard/, { timeout: 15000 });
      await expect(page1.getByText('DEV-CO-B').first()).toBeVisible();

      // Browser 2 signs in
      await page2.goto('/login');
      await page2.getByLabel(/Company Code/i).fill('DEV-CO-A');
      await page2.getByLabel(/Employee ID or Official Email/i).fill('EMP-A-001');
      await page2.getByLabel('Password', { exact: true }).fill(DEV_PASSWORD);
      await page2.getByRole('button', { name: 'Sign In' }).click();
      await expect(page2).toHaveURL(/\/dashboard/, { timeout: 15000 });

      // Browser 1 revokes Browser 2's session
      await page1.getByRole('link', { name: 'Sessions', exact: true }).click();
      await expect(page1).toHaveURL(/\/settings\/sessions/);
      const revokeBtn = page1.getByRole('button', { name: 'Revoke Session' }).first();
      await expect(revokeBtn).toBeVisible({ timeout: 10000 });
      await revokeBtn.click();

      // Browser 2 loses access on reload
      await page2.reload();
      await expect(page2).toHaveURL(/\/login/, { timeout: 15000 });
    } finally {
      await context1.close();
      await context2.close();
    }
  });

  test('Displays validation errors, toggles password visibility, and submits forgot-password', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByText('Employee ID or official email is required.')).toBeVisible();

    const pwdInput = page.getByLabel('Password', { exact: true });
    await pwdInput.fill('test-visibility');
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(pwdInput).toHaveAttribute('type', 'text');

    await page.getByRole('link', { name: 'Forgot Password?' }).click();
    await expect(page).toHaveURL(/\/forgot-password/);
    await page.getByLabel('Official Email').fill('dev.operator.a@example.test');
    await page.getByRole('button', { name: 'Send Reset Instructions' }).click();
    await expect(page.getByText(/If an eligible account exists/i)).toBeVisible({ timeout: 10000 });
  });
});
