import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserSecurityTable1798621294000
  implements MigrationInterface
{
  name = 'CreateUserSecurityTable1798621294000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "user_security" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "twoFactorEnabled" boolean NOT NULL DEFAULT false,
        "twoFactorSecret" text,
        "pendingTwoFactorSecret" text,
        "setupExpiresAt" TIMESTAMP,
        "setupAuthVersion" integer NOT NULL DEFAULT 0,
        "recoveryCodes" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "loginChallengeHash" character varying(255),
        "loginChallengeExpiresAt" TIMESTAMP,
        "loginChallengeAttempts" integer NOT NULL DEFAULT 0,
        "loginChallengeAuthVersion" integer NOT NULL DEFAULT 0,
        "failedAttempts" integer NOT NULL DEFAULT 0,
        "blockedUntil" TIMESTAMP,
        "lastUsedTotpStep" bigint,
        "lastUsedAt" TIMESTAMP,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_user_security" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_user_security_userId" UNIQUE ("userId"),
        CONSTRAINT "FK_user_security_userId"
          FOREIGN KEY ("userId")
          REFERENCES "users"("id")
          ON DELETE CASCADE
          ON UPDATE NO ACTION
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE "user_security"
    `);
  }
}
