-- CreateEnum
CREATE TYPE "DatasetImportStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- AlterTable
ALTER TABLE "Dataset" ADD COLUMN     "failedRows" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "importStatus" "DatasetImportStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "importedAt" TIMESTAMP(3),
ADD COLUMN     "importedRows" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "skippedRows" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "storagePath" TEXT;
