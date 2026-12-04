// import { Module } from '@nestjs/common';
// import { TypeOrmModule } from '@nestjs/typeorm';
// import { StudentKcMastery } from './entities/student-kc-mastery.entity.js';
// import { StudentAiFeedback } from './entities/student-ai-feedback.entity.js';
// import { StudentKcMasteryHistory } from './entities/student-kc-mastery-history.entity.js';
// import { MasteryController } from './controllers/mastery.controller.js';
// import { MasteryFacade } from './facades/mastery.facade.js';
// import { MasteryService } from './services/mastery.service.js';
// import { Misconception } from './entities/misconception.entity.js';

// @Module({
//   imports: [
//     TypeOrmModule.forFeature([
//       StudentKcMastery,
//       Misconception,
//       StudentAiFeedback,
//       StudentKcMasteryHistory,
//     ]),
//   ],
//   controllers: [MasteryController],
//   providers: [MasteryService, MasteryFacade],
//   exports: [MasteryFacade],
// })
// export class MasteryModule {}

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicModule } from '../academic/academic.module.js';
import { DocumentModule } from '../document/document.module.js';
import { StudentKcMastery } from './entities/student-kc-mastery.entity.js';
import { StudentAiFeedback } from './entities/student-ai-feedback.entity.js';
import { StudentKcMasteryHistory } from './entities/student-kc-mastery-history.entity.js';
import { MasteryController } from './controllers/mastery.controller.js';
import { MasteryFacade } from './facades/mastery.facade.js';
import { MasteryService } from './services/mastery.service.js';
import { Misconception } from './entities/misconception.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([StudentKcMastery, Misconception, StudentAiFeedback, StudentKcMasteryHistory]),
    AcademicModule,
    DocumentModule,
  ],
  controllers: [MasteryController],
  providers: [MasteryService, MasteryFacade],
  exports: [MasteryFacade],
})
export class MasteryModule {}
