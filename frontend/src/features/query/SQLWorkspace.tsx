import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  executeQuery,
  type QueryExecutionResponse,
  type QueryResultValue,
} from './api'

type ExecutionState = 'idle' | 'running' | 'success' | 'error' | 'canceled'

const initialQuery = 'SELECT * FROM public.sample_customers LIMIT 100;'

export function SQLWorkspace() {
  const [query, setQuery] = useState(initialQuery)
  const [executionState, setExecutionState] =
    useState<ExecutionState>('idle')
  const [result, setResult] = useState<QueryExecutionResponse | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const activeRequest = useRef<AbortController | null>(null)

  useEffect(
    () => () => {
      activeRequest.current?.abort()
    },
    [],
  )

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (activeRequest.current) return

    const controller = new AbortController()
    activeRequest.current = controller
    setExecutionState('running')
    setResult(null)
    setErrorMessage(null)

    try {
      setResult(await executeQuery(query, controller.signal))
      setExecutionState('success')
    } catch (error) {
      if (controller.signal.aborted) {
        setExecutionState('canceled')
      } else {
        setErrorMessage(getErrorMessage(error))
        setExecutionState('error')
      }
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null
      }
    }
  }

  function cancelQuery() {
    activeRequest.current?.abort()
  }

  return (
    <section
      className="query-panel"
      id="query"
      aria-labelledby="query-title"
    >
      <div className="query-heading">
        <div>
          <div className="card-kicker">READ-ONLY SQL</div>
          <h2 id="query-title">SQL workspace</h2>
        </div>
        <span className="query-mode">READ-ONLY TRANSACTION</span>
      </div>

      <p className="query-note">
        Run one SELECT query. Writes and schema changes are rejected; execution
        is limited to 5 seconds, 500 rows, and 1 MB of result data.
      </p>

      <form className="query-form" onSubmit={handleSubmit}>
        <label htmlFor="sql-editor">Query</label>
        <textarea
          id="sql-editor"
          className="query-editor"
          value={query}
          maxLength={20000}
          onChange={(event) => setQuery(event.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          disabled={executionState === 'running'}
          required
        />
        <div className="query-actions">
          {executionState === 'running' ? (
            <button
              className="connection-button secondary"
              type="button"
              onClick={cancelQuery}
            >
              Cancel query
            </button>
          ) : (
            <button
              className="connection-button primary"
              type="submit"
              disabled={query.trim().length === 0}
            >
              Run query
            </button>
          )}
        </div>
      </form>

      {executionState === 'running' && (
        <p className="query-message" role="status">
          Running read-only query…
        </p>
      )}
      {executionState === 'canceled' && (
        <p className="query-message" role="status">
          Query canceled.
        </p>
      )}
      {errorMessage && (
        <p className="query-message error" role="alert">
          {errorMessage}
        </p>
      )}
      {result && (
        <QueryResults result={result} executionState={executionState} />
      )}
    </section>
  )
}

function QueryResults({
  result,
  executionState,
}: {
  result: QueryExecutionResponse
  executionState: ExecutionState
}) {
  return (
    <section
      className="query-results"
      aria-labelledby="query-results-title"
      aria-live="polite"
    >
      <div className="query-results-heading">
        <h3 id="query-results-title">Results</h3>
        <span>
          {result.rowCount} {result.rowCount === 1 ? 'row' : 'rows'}
        </span>
      </div>
      {executionState === 'success' && result.truncated && (
        <p className="query-message" role="status">
          Showing {result.rows.length} of {result.rowCount} rows. The server
          limited the result size.
        </p>
      )}
      {result.rows.length === 0 ? (
        <p className="query-message" role="status">
          Query completed with no rows.
        </p>
      ) : (
        <div className="query-table-wrap">
          <table className="query-table">
            <thead>
              <tr>
                {result.columns.map((column, index) => (
                  <th scope="col" key={`${column}-${index}`}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((value, columnIndex) => (
                    <td key={`${rowIndex}-${columnIndex}`}>
                      {formatValue(value)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function formatValue(value: QueryResultValue): string {
  if (value === null) return 'NULL'
  if (typeof value === 'string') return value
  if (
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return String(value)
  }
  return JSON.stringify(value)
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'The query could not be completed. Try again.'
}
