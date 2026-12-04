-- AlterTable
ALTER TABLE "InventoryMovement" ADD COLUMN     "movementDate" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Membership" ALTER COLUMN "updatedAt" DROP DEFAULT;
