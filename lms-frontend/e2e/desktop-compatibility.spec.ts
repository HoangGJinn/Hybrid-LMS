import { expect, test, type Page } from '@playwright/test';

type MockRole = 'STUDENT' | 'LECTURER';

const assertNoHorizontalOverflow = async (page: Page) => {
  const viewport = page.viewportSize();
  expect(viewport).toEqual({ width: 1280, height: 720 });

  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    bodyTextLength: document.body.innerText.trim().length,
  }));

  expect(metrics.bodyTextLength).toBeGreaterThan(0);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
};

const mockAuthenticatedRole = async (page: Page, role: MockRole) => {
  const user = {
    id: role === 'STUDENT' ? 'stu-e2e-1' : 'lec-e2e-1',
    email:
      role === 'STUDENT'
        ? 'student01@school.edu.vn'
        : 'lecturer01@school.edu.vn',
    fullName: role === 'STUDENT' ? 'Student E2E' : 'Lecturer E2E',
    role,
    code: role === 'STUDENT' ? 'SV26000001' : 'GV26000001',
    avatarUrl: null,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  await page.route('**/api/auth/**', async (route) => {
    const url = route.request().url();
    if (url.endsWith('/api/auth/login') || url.endsWith('/api/auth/refresh')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          statusCode: 200,
          data: {
            accessToken: 'e2e-access-token',
            user,
          },
        }),
      });
      return;
    }

    if (url.endsWith('/api/auth/me')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          statusCode: 200,
          data: user,
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, statusCode: 200, data: null }),
    });
  });
};

test.describe('Desktop 1280x720 Cross-Browser Compatibility (NFR 2.3.3.2)', () => {
  test('renders login screen cleanly without horizontal overflow', async ({
    page,
  }) => {
    await page.goto('/login');

    await expect(page.getByText('Hybrid LMS')).toBeVisible();
    await expect(page.locator('#username')).toBeVisible();
    await expect(page.locator('#password')).toBeVisible();
    await expect(
      page.getByRole('button', { name: /sign in/i }),
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('renders student workspace pages cleanly without overflow', async ({
    page,
  }) => {
    await mockAuthenticatedRole(page, 'STUDENT');
    await page.goto('/login');

    await page.locator('#username').fill('student01@school.edu.vn');
    await page.locator('#password').fill('Password123!');
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/student$/);
    await assertNoHorizontalOverflow(page);

    await page.goto('/student/exams');
    await expect(page).toHaveURL(/\/student\/exams/);
    await assertNoHorizontalOverflow(page);

    await page.goto('/student/calendar');
    await expect(page).toHaveURL(/\/student\/calendar/);
    await assertNoHorizontalOverflow(page);
  });

  test('renders lecturer workspace dashboard cleanly without overflow', async ({
    page,
  }) => {
    await mockAuthenticatedRole(page, 'LECTURER');
    await page.goto('/login');

    await page.locator('#username').fill('lecturer01@school.edu.vn');
    await page.locator('#password').fill('Password123!');
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/lecturer$/);
    await assertNoHorizontalOverflow(page);
  });
});
