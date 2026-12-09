import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FileModule } from '../../shared/file/file.module.js';
import { AcademicModule } from '../academic/academic.module.js';
import { ContentModule } from '../content/content.module.js';
import { DocumentController } from './controllers/document.controller.js';
import { KcController } from './controllers/kc.controller.js';
import { DocumentTextSegment } from './entities/document-text-segment.entity.js';
import { Document } from './entities/document.entity.js';
import { KcPrerequisite } from './entities/kc-prerequisite.entity.js';
import { KnowledgeComponent } from './entities/knowledge-component.entity.js';
import { SegmentKeyphrase } from './entities/segment-keyphrase.entity.js';
import { SegmentKnowledgeComponent } from './entities/segment-knowledge-component.entity.js';
import { DocumentFacade } from './facades/document.facade.js';
import { DocumentRepository } from './repositories/document.repository.js';
import { KnowledgeComponentRepository } from './repositories/knowledge-component.repository.js';
import { DocumentService } from './services/document.service.js';
import { KcService } from './services/kc.service.js';
import { DocumentCleanupService } from './services/document-cleanup.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DocumentTextSegment,
      Document,
      KnowledgeComponent,
      SegmentKeyphrase,
      SegmentKnowledgeComponent,
      KcPrerequisite,
    ]),
    AcademicModule,
    ContentModule,
    FileModule,
  ],
  controllers: [DocumentController, KcController],
  providers: [
    DocumentRepository,
    KnowledgeComponentRepository,
    DocumentService,
    KcService,
    DocumentFacade,
    DocumentCleanupService,
  ],
  exports: [DocumentFacade],
})
export class DocumentModule {}

