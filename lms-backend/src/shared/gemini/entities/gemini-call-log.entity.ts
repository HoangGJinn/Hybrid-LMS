import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('gemini_call_logs')
export class GeminiCallLog {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Index()
  @Column({ name: 'occurred_at', type: 'timestamptz', default: () => 'now()' })
  occurredAt: Date;

  @Column({ name: 'quota_date', type: 'date' })
  quotaDate: string;

  @Column({ name: 'event_type', type: 'varchar', length: 10, default: 'call' })
  eventType: 'call' | 'invalid';

  @Column({ type: 'varchar', length: 30 })
  kind: string;

  @Column({ type: 'varchar', length: 100 })
  model: string;

  @Column({ type: 'int', default: 0 })
  status: number;

  @Column({ default: true })
  ok: boolean;

  @Column({ name: 'latency_ms', type: 'int', default: 0 })
  latencyMs: number;

  @Column({ name: 'prompt_tokens', type: 'int', default: 0 })
  promptTokens: number;

  @Column({ name: 'output_tokens', type: 'int', default: 0 })
  outputTokens: number;

  @Column({ name: 'thoughts_tokens', type: 'int', default: 0 })
  thoughtsTokens: number;

  @Column({ name: 'total_tokens', type: 'int', default: 0 })
  totalTokens: number;

  @Column({ type: 'varchar', length: 500, nullable: true })
  error: string | null;
}
