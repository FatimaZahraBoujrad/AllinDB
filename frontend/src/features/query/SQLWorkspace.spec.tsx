import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { executeQuery } from './api'
import { SQLWorkspace } from './SQLWorkspace'

vi.mock('./api', () => ({
  executeQuery: vi.fn(),
}))

const mockedExecuteQuery = vi.mocked(executeQuery)

describe('SQLWorkspace', () => {
  afterEach(() => {
    cleanup()
    vi.resetAllMocks()
  })

  it('runs a query and renders bounded results', async () => {
    mockedExecuteQuery.mockResolvedValue({
      columns: ['id', 'name'],
      rows: [
        [1, 'Ada'],
        [2, 'Grace'],
      ],
      rowCount: 502,
      truncated: true,
    })

    render(<SQLWorkspace />)
    fireEvent.click(screen.getByRole('button', { name: 'Run query' }))

    expect(await screen.findByRole('columnheader', { name: 'name' })).toBeTruthy()
    expect(screen.getByText('Ada')).toBeTruthy()
    expect(
      screen.getByText(/Showing 2 of 502 rows\. The server limited the result size\./),
    ).toBeTruthy()
    expect(mockedExecuteQuery).toHaveBeenCalledWith(
      'SELECT * FROM public.sample_customers LIMIT 100;',
      expect.any(AbortSignal),
    )
  })

  it('shows safe API errors', async () => {
    mockedExecuteQuery.mockRejectedValue(
      new Error('Only read-only SELECT queries are supported.'),
    )
    render(<SQLWorkspace />)
    fireEvent.click(screen.getByRole('button', { name: 'Run query' }))

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Only read-only SELECT queries are supported.',
    )
  })

  it('aborts an in-flight query when the user cancels', async () => {
    let activeSignal: AbortSignal | undefined
    mockedExecuteQuery.mockImplementation(
      (_query, signal) =>
        new Promise((_, reject) => {
          activeSignal = signal
          signal.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'))
          })
        }),
    )
    render(<SQLWorkspace />)
    fireEvent.click(screen.getByRole('button', { name: 'Run query' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel query' }))

    expect(await screen.findByText('Query canceled.')).toBeTruthy()
    expect(activeSignal?.aborted).toBe(true)
  })
})
