import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConnectionPanel } from './ConnectionPanel'
import {
  createConnection,
  disconnectConnection,
  getConnectionSessionStatus,
  testConnection,
} from './api'

vi.mock('./api', () => ({
  createConnection: vi.fn(),
  disconnectConnection: vi.fn(),
  getConnectionSessionStatus: vi.fn(),
  testConnection: vi.fn(),
}))

const mockedCreateConnection = vi.mocked(createConnection)
const mockedDisconnectConnection = vi.mocked(disconnectConnection)
const mockedGetConnectionSessionStatus = vi.mocked(getConnectionSessionStatus)
const mockedTestConnection = vi.mocked(testConnection)

describe('ConnectionPanel', () => {
  beforeEach(() => {
    mockedGetConnectionSessionStatus.mockResolvedValue({
      status: 'disconnected',
    })
  })

  afterEach(() => {
    cleanup()
    vi.resetAllMocks()
  })

  it('tests a connection and reports a safe failure', async () => {
    mockedTestConnection.mockRejectedValue(
      new Error('PostgreSQL authentication failed. Check the username and password.'),
    )
    render(<ConnectionPanel onConnectionChange={vi.fn()} />)
    fireEvent.change(await screen.findByLabelText('Password'), {
      target: { value: 'sample-password' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Test connection' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('PostgreSQL authentication failed.')
    expect(alert.textContent).not.toContain('sample-password')
  })

  it('reports a successful connection test without opening a session', async () => {
    mockedTestConnection.mockResolvedValue({ status: 'connected' })
    render(<ConnectionPanel onConnectionChange={vi.fn()} />)
    fireEvent.change(await screen.findByLabelText('Password'), {
      target: { value: 'sample-password' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Test connection' }))

    expect((await screen.findByRole('status')).textContent).toContain(
      'Connection test succeeded.',
    )
    expect(mockedTestConnection).toHaveBeenCalledWith(
      expect.objectContaining({ sslMode: 'disable' }),
    )
    expect(mockedCreateConnection).not.toHaveBeenCalled()
  })

  it('requires TLS automatically when the host changes from the local demo', async () => {
    mockedTestConnection.mockResolvedValue({ status: 'connected' })
    render(<ConnectionPanel onConnectionChange={vi.fn()} />)
    fireEvent.change(await screen.findByLabelText('Host'), {
      target: { value: 'database.example.test' },
    })
    fireEvent.change(await screen.findByLabelText('Password'), {
      target: { value: 'sample-password' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Test connection' }))
    await screen.findByRole('status')

    expect(mockedTestConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'database.example.test',
        sslMode: 'require',
      }),
    )
  })

  it('connects, clears the password from the form, and disconnects', async () => {
    const onConnectionChange = vi.fn()
    mockedCreateConnection.mockResolvedValue({
      status: 'connected',
      connectionId: 'session-id',
    })
    mockedDisconnectConnection.mockResolvedValue({ status: 'disconnected' })
    render(<ConnectionPanel onConnectionChange={onConnectionChange} />)
    fireEvent.change(await screen.findByLabelText('Password'), {
      target: { value: 'sample-password' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Connect' }))

    await screen.findByRole('heading', { name: 'Database connected' })
    expect(mockedCreateConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        host: '127.0.0.1',
        sslMode: 'disable',
        password: 'sample-password',
      }),
    )
    expect(onConnectionChange).toHaveBeenLastCalledWith(true)
    expect(screen.queryByLabelText('Password')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Connect a database' }),
      ).toBeTruthy(),
    )
    expect(mockedDisconnectConnection).toHaveBeenCalledWith('session-id')
    expect(onConnectionChange).toHaveBeenLastCalledWith(false)
  })

  it('restores an existing session after the page is reloaded', async () => {
    const onConnectionChange = vi.fn()
    mockedGetConnectionSessionStatus.mockResolvedValue({
      status: 'connected',
      connectionId: 'restored-session',
    })
    mockedDisconnectConnection.mockResolvedValue({ status: 'disconnected' })
    render(<ConnectionPanel onConnectionChange={onConnectionChange} />)

    await screen.findByRole('heading', { name: 'Database connected' })
    expect(onConnectionChange).toHaveBeenCalledWith(true)
    expect(
      screen.getByText('Restored the active PostgreSQL session.'),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Connect a database' }),
      ).toBeTruthy(),
    )
    expect(mockedDisconnectConnection).toHaveBeenCalledWith('restored-session')
    expect(onConnectionChange).toHaveBeenLastCalledWith(false)
  })
})
