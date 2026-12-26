import { MigrationInterface, QueryRunner } from "typeorm";

export class AddChangeEmailOtpPurpose1798323670057 implements MigrationInterface {
    name = 'AddChangeEmailOtpPurpose1798323670057'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_c9e2186f4821e754700c286969"`);
        await queryRunner.query(`ALTER TYPE "public"."email_verifications_purpose_enum" ADD VALUE 'CHANGE_EMAIL'`);
        await queryRunner.query(`CREATE INDEX "IDX_c9e2186f4821e754700c286969" ON "email_verifications"  ("userId", "purpose") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_c9e2186f4821e754700c286969"`);
        await queryRunner.query(`CREATE TYPE "public"."email_verifications_purpose_enum_old" AS ENUM('EMAIL_VERIFICATION', 'PASSWORD_RESET')`);
        await queryRunner.query(`ALTER TABLE "email_verifications" ALTER COLUMN "purpose" TYPE "public"."email_verifications_purpose_enum_old" USING "purpose"::"text"::"public"."email_verifications_purpose_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."email_verifications_purpose_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."email_verifications_purpose_enum_old" RENAME TO "email_verifications_purpose_enum"`);
        await queryRunner.query(`CREATE INDEX "IDX_c9e2186f4821e754700c286969" ON "email_verifications" USING btree ("purpose", "userId") `);
    }

}
