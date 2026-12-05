-- CreateTable
CREATE TABLE "UsNeSuccessPlanChecklistItemState" (
    "pseudonymizedId" TEXT NOT NULL,
    "focusArea" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "checked" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UsNeSuccessPlanChecklistItemState_pkey" PRIMARY KEY ("pseudonymizedId","focusArea","item")
);
