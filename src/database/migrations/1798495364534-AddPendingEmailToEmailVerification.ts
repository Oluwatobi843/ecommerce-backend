import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPendingEmailToEmailVerification1798495364534 implements MigrationInterface {
    name = 'AddPendingEmailToEmailVerification1798495364534'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "email_verifications" ADD "pendingEmail" character varying(255)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "email_verifications" DROP COLUMN "pendingEmail"`);
    }

}
