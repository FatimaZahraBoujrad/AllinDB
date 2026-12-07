export type QueryResultValue =
  | null
  | boolean
  | number
  | string
  | QueryResultValue[]
  | { [key: string]: QueryResultValue }

export type QueryExecutionResponse = {
  columns: string[]
  rows: QueryResultValue[][]
  rowCount: number
  truncated: boolean
}

export async function executeQuery(
  query: string,
  signal: AbortSignal,
): Promise<QueryExecutionResponse> {
  const response = await fetch('/api/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
    signal,
  })
  const payload: unknown = await response.json()

  if (!response.ok) {
    throw new Error(getErrorMessage(payload))
  }
  if (!isQueryExecutionResponse(payload)) {
    throw new Error('The query response could not be read. Try again.')
  }
  return payload
}

function isQueryExecutionResponse(
  value: unknown,
): value is QueryExecutionResponse {
  if (typeof value !== 'object' || value === null) return false
  if (
    !('columns' in value) ||
    !Array.isArray(value.columns) ||
    !value.columns.every((column) => typeof column === 'string') ||
    !('rows' in value) ||
    !Array.isArray(value.rows)
  ) {
    return false
  }
  const columns = value.columns
  if (
    !value.rows.every(
      (row) =>
        Array.isArray(row) &&
        row.length === columns.length &&
        row.every(isQueryResultValue),
    )
  ) {
    return false
  }
  return (
    'rowCount' in value &&
    typeof value.rowCount === 'number' &&
    Number.isSafeInteger(value.rowCount) &&
    value.rowCount >= 0 &&
    'truncated' in value &&
    typeof value.truncated === 'boolean'
  )
}

function isQueryResultValue(value: unknown): value is QueryResultValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  ) {
    return true
  }
  if (Array.isArray(value)) return value.every(isQueryResultValue)
  if (typeof value !== 'object') return false
  return Object.values(value).every(isQueryResultValue)
}

function getErrorMessage(payload: unknown): string {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'message' in payload &&
    typeof payload.message === 'string'
  ) {
    return payload.message
  }
  return 'The query could not be completed. Try again.'
}
