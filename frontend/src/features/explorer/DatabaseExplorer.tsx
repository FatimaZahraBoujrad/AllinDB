import { useEffect, useState } from 'react'
import {
  getSchemas,
  getTableMetadata,
  getTables,
  type SchemaSummary,
  type TableMetadata,
  type TableSummary,
} from './api'

type LoadState = 'loading' | 'ready' | 'error'

export function DatabaseExplorer() {
  const [schemas, setSchemas] = useState<SchemaSummary[]>([])
  const [schemaState, setSchemaState] = useState<LoadState>('loading')
  const [schemaError, setSchemaError] = useState<string | null>(null)
  const [selectedSchema, setSelectedSchema] = useState<string | null>(null)
  const [tables, setTables] = useState<TableSummary[]>([])
  const [tableState, setTableState] = useState<LoadState>('ready')
  const [tableError, setTableError] = useState<string | null>(null)
  const [selectedTable, setSelectedTable] = useState<string | null>(null)
  const [metadata, setMetadata] = useState<TableMetadata | null>(null)
  const [metadataState, setMetadataState] = useState<LoadState>('ready')
  const [metadataError, setMetadataError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    getSchemas(controller.signal)
      .then((result) => {
        setSchemas(result)
        setSelectedSchema(null)
        setSchemaState('ready')
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setSchemaError(getErrorMessage(error))
        setSchemaState('error')
      })

    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!selectedSchema) return

    const controller = new AbortController()

    getTables(selectedSchema, controller.signal)
      .then((result) => {
        setTables(result)
        setTableState('ready')
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setTableError(getErrorMessage(error))
        setTableState('error')
      })

    return () => controller.abort()
  }, [selectedSchema])

  useEffect(() => {
    if (!selectedSchema || !selectedTable) return

    const controller = new AbortController()

    getTableMetadata(selectedSchema, selectedTable, controller.signal)
      .then((result) => {
        setMetadata(result)
        setMetadataState('ready')
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setMetadataError(getErrorMessage(error))
        setMetadataState('error')
      })

    return () => controller.abort()
  }, [selectedSchema, selectedTable])

  function selectSchema(schemaName: string) {
    if (selectedSchema === schemaName) return
    setSelectedSchema(schemaName)
    setTables([])
    setTableState('loading')
    setTableError(null)
    setSelectedTable(null)
    setMetadata(null)
    setMetadataState('ready')
    setMetadataError(null)
  }

  function selectTable(tableName: string) {
    if (selectedTable === tableName) return
    setSelectedTable(tableName)
    setMetadata(null)
    setMetadataState('loading')
    setMetadataError(null)
  }

  return (
    <section
      className="explorer-panel"
      id="explorer"
      aria-labelledby="explorer-title"
    >
      <div className="explorer-heading">
        <div>
          <div className="card-kicker">DATABASE EXPLORER</div>
          <h2 id="explorer-title">Browse database structure</h2>
        </div>
        {schemaState === 'loading' && (
          <span className="explorer-state" role="status">
            Loading schemas…
          </span>
        )}
      </div>

      {schemaState === 'error' && (
        <p className="explorer-message error" role="alert">
          {schemaError}
        </p>
      )}
      {schemaState === 'ready' && schemas.length === 0 && (
        <p className="explorer-message" role="status">
          No visible PostgreSQL schemas are available to this role.
        </p>
      )}

      {schemas.length > 0 && (
        <div className="explorer-layout">
          <div className="explorer-navigation">
            <section aria-labelledby="schemas-title">
              <h3 id="schemas-title">Schemas</h3>
              <ul className="explorer-list">
                {schemas.map((schema) => (
                  <li key={schema.name}>
                    <button
                      className="explorer-item"
                      type="button"
                      aria-pressed={selectedSchema === schema.name}
                      onClick={() => selectSchema(schema.name)}
                    >
                      <span aria-hidden="true">▱</span>
                      {schema.name}
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            {selectedSchema && (
              <section aria-labelledby="tables-title">
                <h3 id="tables-title">Tables in {selectedSchema}</h3>
                {tableState === 'loading' && (
                  <p className="explorer-message" role="status">
                    Loading tables…
                  </p>
                )}
                {tableState === 'error' && (
                  <p className="explorer-message error" role="alert">
                    {tableError}
                  </p>
                )}
                {tableState === 'ready' && tables.length === 0 && (
                  <p className="explorer-message" role="status">
                    This schema has no visible tables.
                  </p>
                )}
                {tables.length > 0 && (
                  <ul className="explorer-list">
                    {tables.map((table) => (
                      <li key={table.name}>
                        <button
                          className="explorer-item"
                          type="button"
                          aria-pressed={selectedTable === table.name}
                          onClick={() => selectTable(table.name)}
                        >
                          <span aria-hidden="true">▦</span>
                          {table.name}
                          <small>{table.type}</small>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>

          <div className="explorer-details" aria-live="polite">
            {!selectedTable && (
              <p className="explorer-placeholder">
                Select a table to inspect its columns, indexes, and foreign
                keys.
              </p>
            )}
            {metadataState === 'loading' && (
              <p className="explorer-message" role="status">
                Loading table metadata…
              </p>
            )}
            {metadataState === 'error' && (
              <p className="explorer-message error" role="alert">
                {metadataError}
              </p>
            )}
            {metadata && metadataState === 'ready' && (
              <TableDetails metadata={metadata} />
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function TableDetails({ metadata }: { metadata: TableMetadata }) {
  return (
    <div className="table-details">
      <div className="table-details-heading">
        <div>
          <div className="card-kicker">{metadata.schema}</div>
          <h3>{metadata.name}</h3>
        </div>
        <span>{metadata.columns.length} columns</span>
      </div>

      <section aria-labelledby="columns-title">
        <h4 id="columns-title">Columns</h4>
        {metadata.columns.length === 0 ? (
          <p className="explorer-message">No visible columns.</p>
        ) : (
          <div className="explorer-table-wrap">
            <table className="explorer-table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Type</th>
                  <th scope="col">Nullable</th>
                  <th scope="col">Default</th>
                </tr>
              </thead>
              <tbody>
                {metadata.columns.map((column) => (
                  <tr key={column.name}>
                    <th scope="row">{column.name}</th>
                    <td>{column.dataType}</td>
                    <td>{column.nullable ? 'Yes' : 'No'}</td>
                    <td>{column.defaultValue ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="indexes-title">
        <h4 id="indexes-title">Indexes</h4>
        {metadata.indexes.length === 0 ? (
          <p className="explorer-message">No indexes.</p>
        ) : (
          <ul className="metadata-list">
            {metadata.indexes.map((index) => (
              <li key={index.name}>
                <strong>{index.name}</strong>
                <span>
                  {index.method} · {index.columns.join(', ') || 'expression'}
                  {index.isPrimary ? ' · primary' : ''}
                  {index.isUnique && !index.isPrimary ? ' · unique' : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="foreign-keys-title">
        <h4 id="foreign-keys-title">Foreign keys</h4>
        {metadata.foreignKeys.length === 0 ? (
          <p className="explorer-message">No foreign keys.</p>
        ) : (
          <ul className="metadata-list">
            {metadata.foreignKeys.map((foreignKey) => (
              <li key={foreignKey.name}>
                <strong>{foreignKey.name}</strong>
                <span>
                  {foreignKey.columns.join(', ')} →{' '}
                  {foreignKey.referencedSchema}.{foreignKey.referencedTable} (
                  {foreignKey.referencedColumns.join(', ')})
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'The explorer request could not be completed. Try again.'
}
