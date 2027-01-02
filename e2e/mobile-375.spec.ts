import { expect, test } from '@playwright/test';

test.describe('StarryMail Mobile 375px E2E', () => {
  test('pure HttpOnly Cookie login, 375px drawers, mail reading, unlimited invites, and logout', async ({ page }) => {
    await page.goto('/');

    // 1. Auth screen fits 375px without horizontal overflow + verify 8-language switcher works on Auth screen (incl. Forgot Password)
    const emailInput = page.locator('form input[type="text"]').first();
    await expect(emailInput).toBeVisible();
    const authOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(authOverflow).toBe(true);

    const langTrigger = page.getByRole('button', { name: /界面语言|Display Language|表示言語/i });
    await langTrigger.click();
    await page.getByRole('option', { name: /日本語/i }).click();
    await expect(page.getByText('パスワードをお忘れですか？')).toBeVisible();
    await page.getByRole('button', { name: 'パスワードをお忘れですか？' }).click();
    await expect(page.getByText('パスワード再設定')).toBeVisible();
    await page.getByRole('button', { name: 'ログインに戻る' }).click();

    await page.getByRole('button', { name: /表示言語/i }).click();
    await page.getByRole('option', { name: /English/i }).click();
    await expect(page.getByText('Forgot password?')).toBeVisible();
    await emailInput.fill('admin@example.com');
    await page.locator('form input[type="password"]').first().fill('wrong-password-123');
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText('Invalid email or password')).toBeVisible();

    await page.getByRole('button', { name: /Display Language/i }).click();
    await page.getByRole('option', { name: /简体中文/i }).click();
    await expect(page.getByText('忘记密码？')).toBeVisible();

    // 2. Sign in as seeded admin
    await emailInput.fill('admin@example.com');
    await page.locator('form input[type="password"]').first().fill('admin123456');
    await page.locator('form button[type="submit"]').click();

    // Seeded email should appear in the 375px inbox
    await expect(page.getByText('Your E2E login verification code is 918273')).toBeVisible();

    // 3. Verify NO JWT is stored anywhere in localStorage or sessionStorage
    const leakedTokens = await page.evaluate(() => {
      const hits: string[] = [];
      for (const store of [localStorage, sessionStorage]) {
        for (let i = 0; i < store.length; i += 1) {
          const k = store.key(i) || '';
          const v = store.getItem(k) || '';
          if (k.includes('token') || /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(v)) {
            hits.push(k);
          }
        }
      }
      return hits;
    });
    expect(leakedTokens).toEqual([]);

    // 4. Reload page and verify HttpOnly cookie session persists automatically
    await page.reload();
    await expect(page.getByText('Your E2E login verification code is 918273')).toBeVisible();

    // 5. No horizontal overflow on 375px inbox
    const inboxOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(inboxOverflow).toBe(true);

    // 6. Open mobile right drawer (Alias shelf) and close it via Escape
    const shelfBtn = page.getByRole('button', { name: /邮箱身份池|Identity Pool|Alias Pool|目录/i });
    await shelfBtn.click();
    const mobileDialog = page.locator('[role="dialog"]');
    await expect(mobileDialog).toBeVisible();
    await expect(mobileDialog.getByText('admin@example.com').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(mobileDialog).toBeHidden();

    // 7. Open seeded email reading view on 375px and close it
    await page.getByText('Your E2E login verification code is 918273').click();
    await expect(page.getByRole('heading', { name: 'Your E2E login verification code is 918273' })).toBeVisible();
    await expect(page.getByText('918273').first()).toBeVisible();
    await page.keyboard.press('Escape');

    // 8. Verify AdminMailDirectoryPod header-click collapse/expand + GlassDatePicker + unlimited invites
    const menuBtn = page.getByRole('button', { name: /导航菜单|Navigation/i });
    await menuBtn.click();
    await expect(mobileDialog).toBeVisible();
    await mobileDialog.getByRole('button').filter({ hasText: /全部邮件|All Mail/ }).first().click();
    await expect(mobileDialog).toBeHidden();

    const dirTrigger = page.getByRole('button', { name: /展开用户与副邮箱归类|Open user & mailbox classification/i });
    await dirTrigger.click();
    await expect(mobileDialog).toBeVisible();
    const userHeaderToggle = mobileDialog.locator('[role="button"][aria-expanded]').first();
    await expect(userHeaderToggle).toHaveAttribute('aria-expanded', 'true');
    await userHeaderToggle.click();
    await expect(userHeaderToggle).toHaveAttribute('aria-expanded', 'false');
    await userHeaderToggle.click();
    await expect(userHeaderToggle).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(mobileDialog).toBeHidden();

    // Open mobile left navigation drawer -> navigate to Invite Keys -> verify GlassDatePicker typing, Year/Month picker & portal
    await page.getByRole('button', { name: /导航菜单|Navigation/i }).first().click();
    await expect(mobileDialog).toBeVisible();
    await mobileDialog.getByRole('button').filter({ hasText: /注册密钥|Invite Keys/ }).first().click();
    await expect(mobileDialog).toBeHidden();
    await page.getByRole('button', { name: /添加注册码|New Invite Key/i }).click();
    const maxUsesInput = page.getByRole('spinbutton', { name: /可用次数|Max uses/i });
    await expect(maxUsesInput).toHaveValue('0');
    const dateInput = page.getByRole('textbox', { name: /过期时间|Expiration Date/i });
    await dateInput.fill('20261229');
    await expect(dateInput).toHaveValue('2026-12-29');
    await page.getByRole('button', { name: /过期时间|Expiration Date/i }).click();
    await page.getByRole('button', { name: /2026年/ }).click();
    await page.getByRole('button', { name: '2027', exact: true }).click();
    await page.getByRole('button', { name: /1月|Jan/i }).first().click();
    await expect(page.getByRole('button', { name: '今天' })).toBeVisible();
    await page.getByRole('button', { name: '今天' }).click();
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText('剩余次数：无限')).toBeVisible();

    // Verify no unreplaced native date/checkbox/range controls exist anywhere in rendered settings
    const nativeControlCount = await page.evaluate(
      () => document.querySelectorAll('input[type="date"], input[type="checkbox"], input[type="range"], select').length
    );
    expect(nativeControlCount).toBe(0);

    // Navigate to System Settings -> Domains & Storage -> verify D1/R2 cards and no S3 UI
    await page.getByRole('button', { name: /导航菜单|Navigation/i }).first().click();
    await expect(mobileDialog).toBeVisible();
    await mobileDialog.getByRole('button').filter({ hasText: /系统设置|System/ }).first().click();
    await expect(mobileDialog).toBeHidden();

    // Switch to Domains & Storage category and verify D1/R2 status without S3 inputs
    await page.getByRole('button').filter({ hasText: /域名与存储|Domains & Storage/ }).click();
    await expect(page.getByText('D1 主数据库')).toBeVisible();
    await expect(page.getByText('S3 接口地址 (HTTPS)')).toHaveCount(0);

    // Switch to Site & Notice -> switch language to English -> verify both top marquee and System Notice fields translate live
    await page.getByRole('button').filter({ hasText: /站点与更新|Site & Updates/ }).click();
    await expect(page.locator('input[placeholder="公告标题"]')).toHaveValue('欢迎使用 StarryMail');
    await page.getByRole('button', { name: /界面语言|Display Language/i }).click();
    await page.getByRole('option', { name: /English/i }).click();
    await expect(page.locator('[role="alert"]').getByText(/Welcome to StarryMail/).first()).toBeVisible();
    await expect(page.locator('input[placeholder="Notice title"]')).toHaveValue('Welcome to StarryMail');
    await page.getByRole('button', { name: /Display Language/i }).click();
    await page.getByRole('option', { name: /简体中文/i }).click();
    await expect(page.locator('input[placeholder="公告标题"]')).toHaveValue('欢迎使用 StarryMail');

    const settingsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(settingsOverflow).toBe(true);

    // Log out from Settings mobile drawer and confirm reload stays on Auth screen
    const settingsMenuBtn = page.getByRole('button', { name: /导航菜单|Navigation/i });
    await settingsMenuBtn.click();
    await expect(mobileDialog).toBeVisible();
    await mobileDialog.getByRole('button').filter({ hasText: /退出|Log out|Sign out/i }).click();

    await expect(page.locator('form input[type="password"]').first()).toBeVisible();
    await page.reload();
    await expect(page.locator('form input[type="password"]').first()).toBeVisible();
  });
});
