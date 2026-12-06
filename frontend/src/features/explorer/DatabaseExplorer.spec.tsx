import {
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DatabaseExplorer } from './DatabaseExplorer'
import {
  getSchemas,
  getTableMetadata,
  getTables,
} from './api'

vi.mock('./api', () => ({
  getSchemas: vi.fn(),
  getTables: vi.fn(),
  getTableMetadata: vi.fn(),
}))

const mockedGetSchemas = vi.mocked(getSchemas)
const mockedGetTables = vi.mocked(getTables)
const mockedGetTableMetadata = vi.mocked(getTableMetadata)

describe('DatabaseExplorer', () => {
  afterEach(() => {
    cleanup()
    vi.resetAllMocks()
  })

  it('navigates from a schema to a table and displays its metadata', async () => {
    mockedGetSchemas.mockResolvedValue([{ name: 'public' }])
    mockedGetTables.mockResolvedValue([
      { name: 'sample_customers', type: 'table' },
    ])
    mockedGetTableMetadata.mockResolvedValue({
      schema: 'public',
      name: 'sample_customers',
      columns: [
        {
          name: 'id',
          dataType: 'integer',
          nullable: false,
          defaultValue: null,
        },
      ],
      indexes: [
        {
          name: 'sample_customers_pkey',
          method: 'btree',
          isPrimary: true,
          isUnique: true,
          columns: ['id'],
        },
      ],
      foreignKeys: [],
    })

    render(<DatabaseExplorer />)
    fireEvent.click(await screen.findByRole('button', { name: 'public' }))
    fireEvent.click(
      await screen.findByRole('button', { name: /sample_customers/ }),
    )

    expect(await screen.findByText('integer')).toBeTruthy()
    expect(screen.getByText('sample_customers_pkey')).toBeTruthy()
    expect(screen.getByText('No foreign keys.')).toBeTruthy()
    expect(mockedGetTables).toHaveBeenCalledWith(
      'public',
      expect.any(AbortSignal),
    )
    expect(mockedGetTableMetadata).toHaveBeenCalledWith(
      'public',
      'sample_customers',
      expect.any(AbortSignal),
    )
  })

  it('shows a clear empty state when no schemas are visible', async () => {
    mockedGetSchemas.mockResolvedValue([])
    render(<DatabaseExplorer />)

    expect(
      await screen.findByText(
        'No visible PostgreSQL schemas are available to this role.',
      ),
    ).toBeTruthy()
  })

  it('shows an empty table state for schemas with no visible tables', async () => {
    mockedGetSchemas.mockResolvedValue([{ name: 'empty_schema' }])
    mockedGetTables.mockResolvedValue([])
    render(<DatabaseExplorer />)
    fireEvent.click(await screen.findByRole('button', { name: 'empty_schema' }))

    expect(
      await screen.findByText('This schema has no visible tables.'),
    ).toBeTruthy()
  })

  it('reports metadata permission failures without hiding the error', async () => {
    mockedGetSchemas.mockRejectedValue(
      new Error('The PostgreSQL role does not have permission to browse this metadata.'),
    )
    render(<DatabaseExplorer />)

    expect((await screen.findByRole('alert')).textContent).toContain(
      'does not have permission',
    )
  })
})
