import { Entity, PrimaryColumn, ManyToOne, JoinColumn, Check } from 'typeorm';
import { KnowledgeComponent } from './knowledge-component.entity.js';

@Entity('kc_prerequisites')
@Check('"kc_id" <> "prereq_kc_id"')
export class KcPrerequisite {
  @PrimaryColumn({ name: 'kc_id', type: 'uuid' })
  kcId: string;

  @PrimaryColumn({ name: 'prereq_kc_id', type: 'uuid' })
  prereqKcId: string;

  @ManyToOne(() => KnowledgeComponent, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'kc_id' })
  knowledgeComponent: KnowledgeComponent;

  @ManyToOne(() => KnowledgeComponent, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'prereq_kc_id' })
  prerequisite: KnowledgeComponent;
}