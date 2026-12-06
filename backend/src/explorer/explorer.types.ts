export type SchemaSummary = {
  name: string;
};

export type TableSummary = {
  name: string;
  type: 'table' | 'partitioned table' | 'view' | 'materialized view' | 'foreign table';
};

export type ColumnMetadata = {
  name: string;
  dataType: string;
  nullable: boolean;
  defaultValue: string | null;
};

export type IndexMetadata = {
  name: string;
  method: string;
  isPrimary: boolean;
  isUnique: boolean;
  columns: string[];
};

export type ForeignKeyMetadata = {
  name: string;
  columns: string[];
  referencedSchema: string;
  referencedTable: string;
  referencedColumns: string[];
};

export type TableMetadata = {
  schema: string;
  name: string;
  columns: ColumnMetadata[];
  indexes: IndexMetadata[];
  foreignKeys: ForeignKeyMetadata[];
};
