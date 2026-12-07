import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConnectionsModule } from './connections/connections.module.js';
import { ExplorerModule } from './explorer/explorer.module.js';
import { QueryModule } from './query/query.module.js';

@Module({
  imports: [ConnectionsModule, ExplorerModule, QueryModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
