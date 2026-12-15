import { expect, test } from '@playwright/test'

test('shows a Russian rate-limit message and locks OTP controls after 429', async ({ page }) => {
  await page.route('**/auth/request-otp', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true }),
    })
  })

  await page.route('**/auth/verify-otp', async (route) => {
    await route.fulfill({
      status: 429,
      contentType: 'application/json',
      body: JSON.stringify({ ok: false, error: 'too_many_requests' }),
    })
  })

  await page.goto('/login')
  await page.getByLabel('Ваша почта').fill('otp-rate-limit@example.com')
  await page.getByRole('checkbox', { name: /Даю согласие/ }).check()
  await page.getByRole('button', { name: 'Получить код' }).click()

  await expect(page.getByText('Код отправили на')).toBeVisible()
  const codeInput = page.getByLabel('Введите код из письма')
  await codeInput.fill('000000')
  const submit = page.getByRole('button', { name: 'Войти', exact: true })
  await submit.click()

  await expect(page.getByRole('alert')).toHaveText(
    'Слишком много попыток. Попробуйте снова через 10 мин.',
  )
  await expect(codeInput).toBeDisabled()
  await expect(submit).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Повторная отправка временно заблокирована' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Не та почта?' })).toBeEnabled()
})
