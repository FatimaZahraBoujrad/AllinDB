export type SchemaSummary = {
  name: string
}

export type TableSummary = {
  name: string
  type:
    | 'table'
    | 'partitioned table'
    | 'view'
    | 'materialized view'
    | 'foreign table'
}

export type ColumnMetadata = {
  name: string
  dataType: string
  nullable: boolean
  defaultValue: string | null
}

export type IndexMetadata = {
  name: string
  method: string
  isPrimary: boolean
  isUnique: boolean
  columns: string[]
}

export type ForeignKeyMetadata = {
  name: string
  columns: string[]
  referencedSchema: string
  referencedTable: string
  referencedColumns: string[]
}

export type TableMetadata = {
  schema: string
  name: string
  columns: ColumnMetadata[]
  indexes: IndexMetadata[]
  foreignKeys: ForeignKeyMetadata[]
}

export function getSchemas(signal?: AbortSignal): Promise<SchemaSummary[]> {
  return request('/api/schemas', signal)
}

export function getTables(
  schemaName: string,
  signal?: AbortSignal,
): Promise<TableSummary[]> {
  return request(
    `/api/schemas/${encodeURIComponent(schemaName)}/tables`,
    signal,
  )
}

export function getTableMetadata(
  schemaName: string,
  tableName: string,
  signal?: AbortSignal,
): Promise<TableMetadata> {
  return request(
    `/api/schemas/${encodeURIComponent(schemaName)}/tables/${encodeURIComponent(tableName)}`,
    signal,
  )
}

async function request<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal })
  const payload: unknown = await response.json()

  if (!response.ok) {
    throw new Error(getErrorMessage(payload))
  }

  return payload as T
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
  return 'The explorer request could not be completed. Try again.'
}
