-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "recommendationLease" UUID,
ADD COLUMN     "recommendationLeaseUntil" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "Recommendation" ADD COLUMN     "actionCategory" VARCHAR(40),
ADD COLUMN     "decidedAt" TIMESTAMPTZ(3),
ADD COLUMN     "decidedById" UUID,
ADD COLUMN     "evidence" JSONB,
ADD COLUMN     "evidenceKey" VARCHAR(64),
ADD COLUMN     "messageDraft" VARCHAR(2000),
ADD COLUMN     "model" VARCHAR(80),
ADD COLUMN     "pendingKey" VARCHAR(64),
ADD COLUMN     "provider" VARCHAR(80),
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "Recommendation_pendingKey_key" ON "Recommendation"("pendingKey");

-- AddForeignKey
ALTER TABLE "Recommendation" ADD CONSTRAINT "Recommendation_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
