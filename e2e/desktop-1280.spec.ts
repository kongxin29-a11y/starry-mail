import { expect, test } from '@playwright/test';

test.describe('StarryMail Desktop 1280x800 E2E', () => {
  test('login, mint alias, read email & OTP, internal send, language/theme switch, and logout', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');

    // 1. Login on 1280x800 desktop viewport
    const emailInput = page.locator('form input[type="text"]').first();
    await expect(emailInput).toBeVisible();
    await emailInput.fill('admin@example.com');
    await page.locator('form input[type="password"]').first().fill('admin123456');
    await page.locator('form button[type="submit"]').click();

    await expect(page.getByText('Your E2E login verification code is 918273')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(overflow).toBe(true);

    // 2. Mint a custom alias in the right Identity Shelf pod
    const aliasPrefix = `e2e-${Date.now().toString(36)}`;
    const mintedAddress = `${aliasPrefix}@example.com`;
    const prefixInput = page.getByPlaceholder('输入前缀');
    await expect(prefixInput).toBeVisible();
    await prefixInput.fill(aliasPrefix);
    await prefixInput.press('Enter');
    await expect(page.getByText(mintedAddress).first()).toBeVisible();

    // 3. Read seeded email & verify OTP code 918273 is extracted and visible
    await page.getByText('Your E2E login verification code is 918273').click();
    await expect(page.getByRole('heading', { name: 'Your E2E login verification code is 918273' })).toBeVisible();
    await expect(page.getByText('918273').first()).toBeVisible();
    await page.keyboard.press('Escape');

    // 4. Send an internal email to the freshly minted alias (zero external provider required)
    await page.getByRole('button', { name: '撰写邮件', exact: true }).click();
    const composer = page.getByRole('dialog', { name: /撰写|新建|Compose|New/i });
    await expect(composer).toBeVisible();

    const toInput = composer.getByPlaceholder('输入邮箱，按回车或空格添加...');
    await toInput.fill(mintedAddress);
    await toInput.press('Enter');

    const subject = `Desktop E2E internal test ${aliasPrefix}`;
    await composer.getByPlaceholder('输入邮件主题...').fill(subject);
    await composer.getByPlaceholder('输入邮件正文...').fill('Hello from Playwright desktop E2E!');
    await composer.getByRole('button', { name: /发送邮件|发送/ }).first().click();
    await expect(composer).toBeHidden();

    // Verify sent email lands in Sent folder
    await page.getByRole('button').filter({ hasText: /^已发送/ }).first().click();
    await expect(page.getByText(subject).first()).toBeVisible();

    // 5. Switch theme light -> dark -> light
    const initiallyDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    const themeToggle = page.getByRole('button', { name: /切换到深色模式|切换到浅色模式/ });
    await themeToggle.click();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
      .toBe(!initiallyDark);
    await themeToggle.click();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
      .toBe(initiallyDark);

    // 6. Switch language via System Settings -> Site & Updates -> verify dynamic English chunk loads cleanly
    await page.getByRole('button').filter({ hasText: /系统设置|System/ }).first().click();
    await page.getByRole('button').filter({ hasText: /站点与更新|Site & Updates/ }).click();
    const langBtn = page.getByRole('button', { name: /界面语言|Display Language/i });
    await expect(langBtn).toBeVisible();
    await langBtn.click();
    await page.getByRole('option', { name: /English/i }).click();
    await expect(page.getByRole('button', { name: /Compose/i }).first()).toBeVisible();

    // Switch back to Simplified Chinese
    await page.getByRole('button', { name: /Display Language/i }).click();
    await page.getByRole('option', { name: /简体中文/i }).click();
    await expect(page.getByRole('button', { name: '撰写邮件', exact: true })).toBeVisible();

    // 7. Logout cleanly
    await page.getByRole('button').filter({ hasText: /退出|Log out|Sign out/i }).first().click();
    await expect(page.locator('form input[type="password"]').first()).toBeVisible();

    expect(errors).toEqual([]);
  });
});
