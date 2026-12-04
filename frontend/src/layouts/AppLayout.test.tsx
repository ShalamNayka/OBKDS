import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setToken } from '@/lib/api';
import { THEME_KEY } from '@/context/ThemeContext';
import { LANG_KEY } from '@/i18n/I18nContext';
import { mockFetch, renderWithProviders, testUser } from '@/test/utils';
import { AppLayout } from './AppLayout';

function renderLayout() {
  setToken('valid');
  mockFetch({ '/api/auth/me': testUser, '/api/notifications/unread-count': { count: 0 } });
  return renderWithProviders(<AppLayout />, { route: '/app/documents/5', path: '/app/*' });
}

describe('AppLayout', () => {
  it('collapses the sidebar to icons only and expands it again', async () => {
    const user = userEvent.setup();
    renderLayout();
    const sidebar = screen.getAllByRole('complementary')[0];

    // Expanded: labels are visible text
    expect(await screen.findAllByText('Dashboard')).not.toHaveLength(0);

    await user.click(within(sidebar).getByRole('button', { name: 'Collapse sidebar' }));
    expect(sidebar).toHaveClass('w-[72px]');
    // Collapsed: label text is gone, but the link is still reachable by its name (icon + tooltip)
    expect(screen.queryByText('Dashboard')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('title', 'Dashboard');
    expect(localStorage.getItem('obkds-sidebar-collapsed')).toBe('1');

    await user.click(within(sidebar).getByRole('button', { name: 'Expand sidebar' }));
    expect(sidebar).toHaveClass('w-64');
    expect(screen.getAllByText('Dashboard')).not.toHaveLength(0);
  });

  it('has the Light / Dark selector only in the top bar (none in the sidebar)', async () => {
    const user = userEvent.setup();
    localStorage.setItem(THEME_KEY, 'light');
    renderLayout();
    const header = screen.getByRole('banner');
    const sidebar = screen.getAllByRole('complementary')[0];
    expect(within(sidebar).queryByRole('radiogroup', { name: 'Theme' })).not.toBeInTheDocument();
    expect(within(sidebar).queryByRole('button', { name: /theme/i })).not.toBeInTheDocument();

    await user.click(within(header).getByRole('radio', { name: 'Dark' }));
    expect(document.documentElement).toHaveClass('dark');
    expect(within(header).getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');

    await user.click(within(header).getByRole('radio', { name: 'Light' }));
    expect(document.documentElement).not.toHaveClass('dark');
  });

  it('switches the whole app language from the selector beside the bell, and remembers it', async () => {
    const user = userEvent.setup();
    renderLayout();
    const header = screen.getByRole('banner');
    const sidebar = screen.getAllByRole('complementary')[0];
    const bell = within(header).getByRole('button', { name: 'Notifications' });
    const picker = within(header).getByRole('button', { name: /Language/ });
    // the language selector sits right before the notification bell
    expect(picker.compareDocumentPosition(bell) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await user.click(picker);
    for (const native of ['English', 'ಕನ್ನಡ', 'हिन्दी', 'తెలుగు', 'தமிழ்']) {
      expect(screen.getByRole('menuitemradio', { name: new RegExp(native) })).toBeInTheDocument();
    }
    await user.click(screen.getByRole('menuitemradio', { name: /हिन्दी/ }));

    expect(within(sidebar).getByText('डैशबोर्ड')).toBeInTheDocument(); // Dashboard
    expect(within(sidebar).getByText('दस्तावेज़')).toBeInTheDocument(); // Documents
    expect(within(header).getByRole('button', { name: 'सूचनाएँ' })).toBeInTheDocument(); // Notifications
    expect(localStorage.getItem(LANG_KEY)).toBe('hi');
    expect(document.documentElement.lang).toBe('hi');
  });

  it('starts in the saved language after a refresh', async () => {
    localStorage.setItem(LANG_KEY, 'ta');
    renderLayout();
    const sidebar = screen.getAllByRole('complementary')[0];
    expect(await within(sidebar).findByText('டாஷ்போர்டு')).toBeInTheDocument();
  });
});
