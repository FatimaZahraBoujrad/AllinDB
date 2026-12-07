import { Module } from '@nestjs/common';
import { ConnectionsModule } from '../connections/connections.module.js';
import { QueryController } from './query.controller.js';
import { QueryService } from './query.service.js';

@Module({
  imports: [ConnectionsModule],
  controllers: [QueryController],
  providers: [QueryService],
})
export class QueryModule {}
