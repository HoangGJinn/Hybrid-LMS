import { test, expect } from '@playwright/test'

test.describe('Authentication & Navigation Flow', () => {
  test('should load login page successfully', async ({ page }) => {
    await page.goto('/login')

    // Verify title contains LMS
    await expect(page).toHaveTitle(/LMS|Hybrid/i)
  })

  test('should render username, password inputs and submit button on login page', async ({ page }) => {
    await page.goto('/login')

    const usernameInput = page.locator('#username')
    const passwordInput = page.locator('#password')
    const submitButton = page.getByRole('button', { name: /sign in/i })

    await expect(usernameInput).toBeVisible()
    await expect(passwordInput).toBeVisible()
    await expect(submitButton).toBeVisible()
  })
})
