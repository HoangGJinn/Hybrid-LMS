import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicModule } from '../academic/academic.module.js';
import { AssessmentGenerationModule } from '../assessment-generation/assessment-generation.module.js';
import { DocumentModule } from '../document/document.module.js';
import { MasteryModule } from '../mastery/mastery.module.js';
import { RoadmapController } from './controllers/roadmap.controller.js';
import { LearningRoadmap } from './entities/learning-roadmap.entity.js';
import { RoadmapItem } from './entities/roadmap-item.entity.js';
import { RoadmapService } from './services/roadmap.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([LearningRoadmap, RoadmapItem]), AcademicModule, AssessmentGenerationModule, DocumentModule, MasteryModule],
  controllers: [RoadmapController],
  providers: [RoadmapService],
})
export class RoadmapModule {}
