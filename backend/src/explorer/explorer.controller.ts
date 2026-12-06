import {
  Controller,
  Get,
  Param,
} from '@nestjs/common';
import { ExplorerService } from './explorer.service.js';
import type {
  SchemaSummary,
  TableMetadata,
  TableSummary,
} from './explorer.types.js';

@Controller('api/schemas')
export class ExplorerController {
  constructor(private readonly explorerService: ExplorerService) {}

  @Get()
  getSchemas(): Promise<SchemaSummary[]> {
    return this.explorerService.getSchemas();
  }

  @Get(':schemaName/tables')
  getTables(
    @Param('schemaName') schemaName: string,
  ): Promise<TableSummary[]> {
    return this.explorerService.getTables(schemaName);
  }

  @Get(':schemaName/tables/:tableName')
  getTable(
    @Param('schemaName') schemaName: string,
    @Param('tableName') tableName: string,
  ): Promise<TableMetadata> {
    return this.explorerService.getTable(schemaName, tableName);
  }
}
