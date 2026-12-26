import { expect, test } from '@playwright/test'

test('@smoke unknown address inside /app lands on the catalog without looping', async ({ page }) => {
  await page.goto('/app/net-takoi/stranicy')

  // Каталог дописывает к адресу параметры карты, поэтому сравниваем путь.
  await expect.poll(() => new URL(page.url()).pathname).toBe('/app/catalog')
})

test('@smoke subscribe window opens over the page and closes without leaving it', async ({ page }) => {
  await page.goto('/tariffs')
  const openButton = page.getByRole('link', { name: 'Попробовать бесплатно' }).first()
  const dialog = page.getByRole('dialog', { name: 'Вход или регистрация' })

  await openButton.click()
  await expect(dialog).toBeVisible()
  await expect(page).toHaveURL(/\/tariffs\/?$/)

  await dialog.getByRole('button', { name: 'Закрыть' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/\/tariffs\/?$/)

  await openButton.click()
  await expect(dialog).toBeVisible()
  await page.goBack()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/\/tariffs\/?$/)
})
