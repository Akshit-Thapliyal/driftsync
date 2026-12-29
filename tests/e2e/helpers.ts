import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** Creates a project and returns the two links shown on screen. */
export async function createProject(page: Page, name = 'North district') {
  await page.goto('/');
  await page.getByLabel('Project name').fill(name);
  await page.getByRole('button', { name: 'Create project' }).click();
  await enterName(page, 'Head office');
  const field = await page.getByLabel('Link for inspectors').inputValue();
  const headOffice = await page.getByLabel('Link for head office').inputValue();
  return { field, headOffice };
}

export async function openLink(page: Page, link: string, person: string) {
  await page.goto(link);
  await enterName(page, person);
  await expect(page.getByRole('navigation', { name: 'Project' })).toBeVisible();
}

async function enterName(page: Page, person: string) {
  await page.getByLabel('Your name').fill(person);
  await page.getByRole('button', { name: 'Open project' }).click();
}

export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((violation) => `${violation.id}: ${violation.nodes[0]?.html}`)).toEqual([]);
}

export async function expectNoSidewaysScroll(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(extra).toBeLessThanOrEqual(0);
}
