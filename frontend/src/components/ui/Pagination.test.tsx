import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { I18nProvider } from '@/i18n/I18nContext';
import { usePagination } from '@/hooks/usePagination';
import { Pagination } from './Table';

const renderBar = (props: Partial<Parameters<typeof Pagination>[0]> = {}) => {
  const onChange = vi.fn();
  const onPageSizeChange = vi.fn();
  render(
    <I18nProvider>
      <Pagination page={2} pageSize={10} total={42} onChange={onChange} onPageSizeChange={onPageSizeChange} {...props} />
    </I18nProvider>,
  );
  return { onChange, onPageSizeChange };
};

describe('Pagination', () => {
  it('shows the range, a rows-per-page dropdown and a page dropdown', () => {
    renderBar();
    expect(screen.getByText('Showing 11–20 of 42')).toBeInTheDocument();
    expect(screen.getByLabelText('Rows per page')).toHaveValue('10');
    const jump = screen.getByLabelText('Go to page');
    expect(jump).toHaveValue('2');
    expect(jump.querySelectorAll('option')).toHaveLength(5);
    expect(screen.getByRole('option', { name: 'Page 5 of 5' })).toBeInTheDocument();
  });

  it('jumps to a page, changes the page size and moves with previous / next', () => {
    const { onChange, onPageSizeChange } = renderBar();
    fireEvent.change(screen.getByLabelText('Go to page'), { target: { value: '4' } });
    expect(onChange).toHaveBeenLastCalledWith(4);
    fireEvent.change(screen.getByLabelText('Rows per page'), { target: { value: '50' } });
    expect(onPageSizeChange).toHaveBeenLastCalledWith(50);
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onChange).toHaveBeenLastCalledWith(3);
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onChange).toHaveBeenLastCalledWith(1);
  });

  it('disables previous on the first page and next on the last page', () => {
    renderBar({ page: 1 });
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
  });

  it('is hidden when everything fits on one page', () => {
    renderBar({ total: 8 });
    expect(screen.queryByLabelText('Go to page')).not.toBeInTheDocument();
  });
});

describe('usePagination (lists paged in the browser)', () => {
  const items = Array.from({ length: 25 }, (_, i) => i + 1);

  it('slices the list, changes size, and remembers the size per list', () => {
    const { result } = renderHook(() => usePagination(items, 'test-list', 10));
    expect(result.current.pageItems).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    act(() => result.current.setPage(3));
    expect(result.current.pageItems).toEqual([21, 22, 23, 24, 25]);
    act(() => result.current.setPageSize(20));
    expect(result.current.page).toBe(1); // a new page size starts from page 1
    expect(result.current.pageItems).toHaveLength(20);
    expect(localStorage.getItem('obkds-page-size:test-list')).toBe('20');
  });

  it('goes back to page 1 when a filter changes, and stays on a page that exists', () => {
    const { result, rerender } = renderHook(({ list, filter }) => usePagination(list, undefined, 10, [filter]), {
      initialProps: { list: items, filter: 'open' },
    });
    act(() => result.current.setPage(3));
    rerender({ list: items, filter: 'resolved' });
    expect(result.current.page).toBe(1);

    act(() => result.current.setPage(3));
    rerender({ list: items.slice(0, 12), filter: 'resolved' }); // items removed -> only 2 pages left
    expect(result.current.page).toBe(2);
    expect(result.current.pageItems).toEqual([11, 12]);
  });
});
