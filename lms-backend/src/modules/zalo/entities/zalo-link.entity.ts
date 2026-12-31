import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('zalo_links')
export class ZaloLink {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Stored as string to stay agnostic to userId format
  @Index({ unique: true })
  @Column({ type: 'varchar' })
  userId: string;

  @Index({ unique: true })
  @Column({ type: 'varchar' })
  chatId: string;

  @CreateDateColumn()
  linkedAt: Date;
}