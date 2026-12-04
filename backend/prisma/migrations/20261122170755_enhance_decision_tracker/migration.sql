/*
  Warnings:

  - A unique constraint covering the columns `[businessId,recommendationId]` on the table `Decision` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Decision" ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "confidence" TEXT,
ADD COLUMN     "evidence" JSONB,
ADD COLUMN     "implementedAt" TIMESTAMP(3),
ADD COLUMN     "priority" TEXT,
ADD COLUMN     "recommendationId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Decision_businessId_recommendationId_key" ON "Decision"("businessId", "recommendationId");
