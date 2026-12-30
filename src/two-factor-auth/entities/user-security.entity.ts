import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

import { User } from '../../user-auth/entities/user.entity';

@Entity('user_security')
export class UserSecurity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  // Two-factor authentication status
  @Column({ type: 'boolean', default: false })
  twoFactorEnabled: boolean;

  // Encrypted active TOTP secret
  @Column({ type: 'text', nullable: true, select: false })
  twoFactorSecret: string | null;

  // Encrypted pending TOTP secret during setup
  @Column({ type: 'text', nullable: true, select: false })
  pendingTwoFactorSecret: string | null;

  @Column({ type: 'timestamp', nullable: true })
  setupExpiresAt: Date | null;

  @Column({ type: 'int', default: 0 })
  setupAuthVersion: number;

  // Recovery codes stored as bcrypt hashes
  @Column({ type: 'jsonb', default: () => "'[]'::jsonb", select: false })
  recoveryCodes: string[];

  // Login challenge
  @Column({ type: 'varchar', length: 255, nullable: true, select: false })
  loginChallengeHash: string | null;

  @Column({ type: 'timestamp', nullable: true })
  loginChallengeExpiresAt: Date | null;

  @Column({ type: 'int', default: 0 })
  loginChallengeAttempts: number;

  @Column({ type: 'int', default: 0 })
  loginChallengeAuthVersion: number;

  // Verification protection
  @Column({ type: 'int', default: 0 })
  failedAttempts: number;

  @Column({ type: 'timestamp', nullable: true })
  blockedUntil: Date | null;

  // TOTP replay protection
  @Column({ type: 'bigint', nullable: true })
  lastUsedTotpStep: string | null;

  @Column({ type: 'timestamp', nullable: true })
  lastUsedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}