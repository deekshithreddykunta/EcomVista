-- CreateEnum
CREATE TYPE "DatasetType" AS ENUM ('PRODUCTS', 'SALES', 'INVENTORY');

-- AlterTable
ALTER TABLE "Dataset" ADD COLUMN     "datasetType" "DatasetType";

-- CreateTable
CREATE TABLE "DatasetValidationIssue" (
    "id" TEXT NOT NULL,
    "datasetId" TEXT NOT NULL,
    "rowNumber" INTEGER,
    "column" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DatasetValidationIssue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DatasetValidationIssue_datasetId_rowNumber_idx" ON "DatasetValidationIssue"("datasetId", "rowNumber");

-- AddForeignKey
ALTER TABLE "DatasetValidationIssue" ADD CONSTRAINT "DatasetValidationIssue_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "Dataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;
