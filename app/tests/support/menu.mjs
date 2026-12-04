// On phones, pages beyond the first four sit behind "เพิ่มเติม": open it first, as a person would.
export async function menuLink(page, name) {
  const menu = page.getByRole('navigation', { name: 'เมนูหลัก' });
  const more = menu.getByRole('button', { name: 'เพิ่มเติม' });
  await menu.waitFor();
  if (await more.isVisible() && await more.getAttribute('aria-expanded') === 'false' &&
    !await menu.getByRole('link', { name, exact: true }).isVisible()) await more.click();
  return menu.getByRole('link', { name, exact: true });
}
