import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { captionsToVtt } from '@/video/script';
import AboutPage from './AboutPage';

// The real Remotion player needs a browser canvas; a stub is enough to test the page.
vi.mock('@/video/ExplainerPlayer', () => ({
  default: ({ showCaptions }: { showCaptions?: boolean }) => <div>Explainer player, captions {showCaptions ? 'on' : 'off'}</div>,
}));

function renderAbout() {
  render(
    <MemoryRouter>
      <AboutPage />
    </MemoryRouter>,
  );
  return screen.getByRole('region', { name: 'How OBKDS Works' });
}

describe('How OBKDS Works section (About page)', () => {
  it('shows the heading, subtitle, Browse more link and the video player', async () => {
    const section = renderAbout();
    expect(within(section).getByText('See how OBKDS finds outdated and conflicting knowledge across your documents in minutes.')).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: /Browse more/ })).toHaveAttribute('href', '/features');
    // in development / tests the live Remotion player is used
    expect(await within(section).findByText(/Explainer player/)).toBeInTheDocument();
  });

  it('keeps captions off until the CC button is pressed', async () => {
    const user = userEvent.setup();
    const section = renderAbout();
    expect(await within(section).findByText('Explainer player, captions off')).toBeInTheDocument();
    const cc = within(section).getByRole('button', { name: /CC off/ });
    expect(cc).toHaveAttribute('aria-pressed', 'false');

    await user.click(cc);
    expect(within(section).getByText('Explainer player, captions on')).toBeInTheDocument();
    expect(within(section).getByRole('button', { name: /CC on/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('builds a valid WebVTT captions file for the MP4 from script.ts', () => {
    const vtt = captionsToVtt([{ start: 0.6, end: 4.8, text: 'Hello' }]);
    expect(vtt).toBe('WEBVTT\n\n1\n00:00:00.600 --> 00:00:04.800\nHello\n');
  });
});
