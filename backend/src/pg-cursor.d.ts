declare module 'pg-cursor' {
  export default class Cursor {
    state: 'initialized' | 'submitted' | 'busy' | 'idle' | 'done' | 'error';
    constructor(
      text: string,
      values?: unknown[],
      config?: { rowMode?: 'array' | 'object' },
    );
    submit(connection: import('pg').Connection): void;
    read(
      rowCount: number,
      callback: (
        error: Error | undefined,
        rows: unknown[][],
        result: { fields: { name: string }[] },
      ) => void,
    ): void;
    close(): Promise<void>;
  }
}
