import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { setToken } from '@/lib/api';
import { mockFetch, renderWithProviders, testUser } from '@/test/utils';
import DocumentsPage from './DocumentsPage';
import { titleFromFileName, validateDocMeta } from './documentValidation';

const TITLE_ERR = 'Title must contain at least 2 characters.';
const DATE_ERR = 'Effective date is required.';
const LIST = { items: [], total: 0, page: 1, page_size: 20 };

describe('validateDocMeta (shared by upload, paste text and edit)', () => {
  const ok = { title: 'Refund Policy', effective_date: '2025-01-01' };

  it('accepts titles of 2+ characters with a date', () => {
    expect(validateDocMeta(ok)).toEqual({});
    expect(validateDocMeta({ ...ok, title: 'HR' })).toEqual({});
    expect(validateDocMeta({ ...ok, title: '  QA  ' })).toEqual({}); // trimmed first
  });

  it('rejects empty, whitespace-only and single-character titles', () => {
    for (const title of ['', '   ', 'A', '  B  ']) expect(validateDocMeta({ ...ok, title }).title).toBe(TITLE_ERR);
  });

  it('requires a valid effective date', () => {
    expect(validateDocMeta({ ...ok, effective_date: '' }).effective_date).toBe(DATE_ERR);
    expect(validateDocMeta({ ...ok, effective_date: '2025-13-45' }).effective_date).toBe('Enter a valid date.');
  });

  it('builds the upload title from the file name', () => {
    expect(titleFromFileName('refund_policy_2025.pdf')).toBe('refund policy 2025');
  });
});

function renderPage() {
  setToken('valid');
  const fetchMock = mockFetch({
    '/api/auth/me': testUser,
    '/api/documents/departments': [],
    '/api/documents/text': { id: 9, title: 'Refund Policy', processed: true },
    '/api/documents/upload': { id: 10, title: 'refund policy', processed: true },
    '/api/documents': LIST,
  });
  renderWithProviders(<DocumentsPage />);
  return fetchMock;
}
const postedTo = (fetchMock: ReturnType<typeof mockFetch>, path: string) =>
  fetchMock.mock.calls.filter(([url, init]) => String(url).includes(path) && (init as RequestInit | undefined)?.method === 'POST');

describe('Paste text form', () => {
  it('shows inline errors and does not call the API for a 1-character title and no date', async () => {
    const fetchMock = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Paste text/ }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'A' } });
    fireEvent.change(within(dialog).getByLabelText('Content'), { target: { value: 'Customers can request a refund within 14 days.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Create & analyse/ }));

    expect(await within(dialog).findByText(TITLE_ERR)).toBeInTheDocument();
    expect(within(dialog).getByText(DATE_ERR)).toBeInTheDocument();
    expect(postedTo(fetchMock, '/api/documents/text')).toHaveLength(0);

    // fixing the fields clears the messages and the document is created
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'Refund Policy' } });
    fireEvent.change(within(dialog).getByLabelText('Effective date'), { target: { value: '2025-01-01' } });
    expect(within(dialog).queryByText(TITLE_ERR)).not.toBeInTheDocument();
    expect(within(dialog).queryByText(DATE_ERR)).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /Create & analyse/ }));
    await waitFor(() => expect(postedTo(fetchMock, '/api/documents/text')).toHaveLength(1));
    const body = JSON.parse((postedTo(fetchMock, '/api/documents/text')[0]![1] as RequestInit).body as string);
    expect(body).toMatchObject({ title: 'Refund Policy', effective_date: '2025-01-01' });
  });

  it('shows the title error when the field is left (blur) with only spaces', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Paste text/ }));
    const title = within(screen.getByRole('dialog')).getByLabelText('Title');
    fireEvent.change(title, { target: { value: '   ' } });
    expect(screen.queryByText(TITLE_ERR)).not.toBeInTheDocument();
    fireEvent.blur(title);
    expect(screen.getByText(TITLE_ERR)).toBeInTheDocument();
  });
});

describe('Upload form', () => {
  it('prefills the title from the file and blocks upload until a date is chosen', async () => {
    const fetchMock = renderPage();
    fireEvent.click((await screen.findAllByRole('button', { name: /Upload document/ }))[0]!);
    const dialog = screen.getByRole('dialog');
    const file = new File(['Refunds are accepted within 14 days.'], 'refund_policy.txt', { type: 'text/plain' });
    fireEvent.change(within(dialog).getByTestId('file-input'), { target: { files: [file] } });
    expect(within(dialog).getByLabelText('Title')).toHaveValue('refund policy');

    fireEvent.click(within(dialog).getByRole('button', { name: /Upload & analyse/ }));
    expect(await within(dialog).findByText(DATE_ERR)).toBeInTheDocument();
    expect(postedTo(fetchMock, '/api/documents/upload')).toHaveLength(0);

    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'X' } });
    fireEvent.blur(within(dialog).getByLabelText('Title'));
    expect(within(dialog).getByText(TITLE_ERR)).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'Refund Policy' } });
    fireEvent.change(within(dialog).getByLabelText('Effective date'), { target: { value: '2025-01-01' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Upload & analyse/ }));
    await waitFor(() => expect(postedTo(fetchMock, '/api/documents/upload')).toHaveLength(1));
    const form = (postedTo(fetchMock, '/api/documents/upload')[0]![1] as RequestInit).body as FormData;
    expect(form.get('title')).toBe('Refund Policy');
    expect(form.get('effective_date')).toBe('2025-01-01');
  });
});
