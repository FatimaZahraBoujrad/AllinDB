import {
  Body,
  Controller,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { QueryDto } from './query.dto.js';
import {
  QueryService,
  type QueryExecutionResult,
} from './query.service.js';

@Controller('api/query')
export class QueryController {
  constructor(private readonly queryService: QueryService) {}

  @Post()
  async execute(
    @Res({ passthrough: true }) response: Response,
    @Body() body: QueryDto,
  ): Promise<QueryExecutionResult> {
    const abortController = new AbortController();
    const handleClose = () => {
      if (!response.writableEnded) abortController.abort();
    };
    response.on('close', handleClose);
    try {
      return await this.queryService.execute(
        body.query,
        abortController.signal,
      );
    } finally {
      response.off('close', handleClose);
    }
  }
}
