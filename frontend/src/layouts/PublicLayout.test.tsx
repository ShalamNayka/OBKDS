import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { THEME_KEY } from '@/context/ThemeContext';
import { LANG_KEY } from '@/i18n/I18nContext';
import { renderWithProviders } from '@/test/utils';
import { PublicLayout } from './PublicLayout';

describe('PublicLayout (landing page header)', () => {
  it('has the Light / Dark selector, and the website follows the saved theme', async () => {
    const user = userEvent.setup();
    localStorage.setItem(THEME_KEY, 'light');
    renderWithProviders(<PublicLayout />);
    const header = screen.getByRole('banner');
    // dark mode applies to the public website too
    expect(header.closest('.themed')).not.toBeNull();

    await user.click(within(header).getAllByRole('radio', { name: 'Dark' })[0]);
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  });

  it('translates the header and footer when a language is chosen', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PublicLayout />);
    const header = screen.getByRole('banner');
    await user.click(within(header).getAllByRole('button', { name: /Language/ })[0]);
    await user.click(screen.getByRole('menuitemradio', { name: /ಕನ್ನಡ/ }));

    expect(within(header).getByText('ವೈಶಿಷ್ಟ್ಯಗಳು')).toBeInTheDocument(); // Features
    expect(within(header).getByText('ಲಾಗ್ ಇನ್')).toBeInTheDocument(); // Log in
    expect(screen.getByRole('contentinfo')).toHaveTextContent('ಉತ್ಪನ್ನ'); // footer "Product"
    expect(localStorage.getItem(LANG_KEY)).toBe('kn');
  });
});
