import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { mockFetch, renderWithProviders } from '@/test/utils';
import DemoPage from './DemoPage';
import { JOB_DOMAINS, validateDemo } from './demoValidation';

const valid = { full_name: 'Jane Doe', email: 'jane@acme.com', company: 'Acme', job_role: 'IT & Engineering', company_size: '51-200', message: '' };
const WORDS = 'Enter at least 4 letters. Use only letters and single spaces.';
const EMAIL = 'Enter a valid email address ending in .com.';

function fillForm() {
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: valid.full_name } });
  fireEvent.change(screen.getByLabelText('Business email'), { target: { value: valid.email } });
  fireEvent.change(screen.getByLabelText('Company name'), { target: { value: valid.company } });
  fireEvent.change(screen.getByLabelText('Job domain'), { target: { value: valid.job_role } });
  fireEvent.change(screen.getByLabelText('Company size'), { target: { value: valid.company_size } });
}

describe('validateDemo', () => {
  it('accepts a valid submission and the examples from the spec', () => {
    expect(validateDemo(valid)).toEqual({});
    expect(validateDemo({ ...valid, full_name: 'John Smith', company: 'Atlas Systems', job_role: 'Human Resources (HR)' })).toEqual({});
  });

  it('rejects missing fields and free email providers', () => {
    const errors = validateDemo({ ...valid, full_name: '', email: 'jane@gmail.com', company_size: '' });
    expect(errors.full_name).toBe(WORDS);
    expect(errors.email).toMatch(/business email/);
    expect(errors.company_size).toBeDefined();
  });

  it('only accepts a job domain from the dropdown list', () => {
    const junk = 'ef&elNKOg/@A|!M7q>8|{jXNL28^£,/gyi6PA3EzYO|M_Spa`Q';
    for (const bad of [junk, 'Software Engineer', '']) {
      expect(validateDemo({ ...valid, job_role: bad }).job_role).toBe('Please select a job domain.');
    }
    for (const ok of JOB_DOMAINS) expect(validateDemo({ ...valid, job_role: ok }).job_role).toBeUndefined();
  });

  it('rejects numbers, symbols, fewer than 4 letters and bad spacing in text fields', () => {
    for (const bad of ['Acm', 'Acme2', 'Acme-Co', 'Acme  Co', ' Acme', 'Acme ', '']) {
      expect(validateDemo({ ...valid, company: bad }).company).toBe(WORDS);
    }
    expect(validateDemo({ ...valid, full_name: 'Jo Li' }).full_name).toBeUndefined(); // exactly 4 letters
    expect(validateDemo({ ...valid, full_name: 'Jon' }).full_name).toBe(WORDS);
    expect(validateDemo({ ...valid, company: 'Acme Inc.' }).company).toBe(WORDS);
    expect(validateDemo({ ...valid, company: 'Atlas 2' }).company).toBe(WORDS);
  });

  it('requires a valid email ending in .com', () => {
    for (const bad of ['janeacme.com', 'jane@acme.io', 'jane@acme', 'ja ne@acme.com', 'jane@@acme.com', 'jane@.com']) {
      expect(validateDemo({ ...valid, email: bad }).email).toBe(EMAIL);
    }
    expect(validateDemo({ ...valid, email: 'something@example.com' }).email).toBeUndefined();
  });
});

describe('DemoPage', () => {
  it('shows no helper text or errors before interaction', () => {
    renderWithProviders(<DemoPage />);
    expect(screen.queryByText(/characters\. Letters/)).not.toBeInTheDocument();
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });

  it('shows an error on blur, and clears it as soon as the value is corrected', () => {
    renderWithProviders(<DemoPage />);
    const company = screen.getByLabelText('Company name');
    fireEvent.change(company, { target: { value: 'Acm' } });
    expect(screen.queryByText(WORDS)).not.toBeInTheDocument(); // not while typing the first time
    fireEvent.blur(company);
    expect(screen.getByText(WORDS)).toBeInTheDocument();
    fireEvent.change(company, { target: { value: 'Acme' } });
    expect(screen.queryByText(WORDS)).not.toBeInTheDocument();
  });

  it('checks the job domain and company size dropdowns only on submit', () => {
    renderWithProviders(<DemoPage />);
    const domain = screen.getByLabelText('Job domain');
    expect(domain.tagName).toBe('SELECT');
    expect(screen.getByRole('option', { name: 'Human Resources (HR)' })).toBeInTheDocument();
    fireEvent.blur(domain);
    fireEvent.blur(screen.getByLabelText('Company size'));
    expect(screen.queryByText('Please select a job domain.')).not.toBeInTheDocument();
    expect(screen.queryByText('Please select a company size.')).not.toBeInTheDocument();
  });

  it('shows validation errors and does not submit an empty form', async () => {
    const fetchMock = mockFetch({});
    renderWithProviders(<DemoPage />);
    fireEvent.click(screen.getByRole('button', { name: /request demo/i }));
    expect(await screen.findAllByText(WORDS)).toHaveLength(2); // name, company
    expect(screen.getByText('Please select a job domain.')).toBeInTheDocument();
    expect(screen.getByText(EMAIL)).toBeInTheDocument();
    expect(screen.getByText('Please select a company size.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('submits to the API and shows the success state', async () => {
    const fetchMock = mockFetch({ '/api/public/demo-requests': { id: 1, ...valid, status: 'new', created_at: '2026-11-25T00:00:00Z' } });
    renderWithProviders(<DemoPage />);
    fillForm();
    fireEvent.click(screen.getByRole('button', { name: /request demo/i }));
    expect(await screen.findByText(/Thank you, Jane!/)).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/public/demo-requests');
    expect(JSON.parse(init.body as string)).toMatchObject({ email: 'jane@acme.com', job_role: 'IT & Engineering', company_size: '51-200' });
  });

  it('shows the server error message', async () => {
    mockFetch({ '/api/public/demo-requests': () => new Response(JSON.stringify({ detail: 'Service unavailable' }), { status: 503 }) });
    renderWithProviders(<DemoPage />);
    fillForm();
    fireEvent.click(screen.getByRole('button', { name: /request demo/i }));
    expect(await screen.findByText('Service unavailable')).toBeInTheDocument();
  });
});
