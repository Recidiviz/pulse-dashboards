-- CreateTable
CREATE TABLE "ProgramStar" (
    "pseudonymizedId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "starred" BOOLEAN NOT NULL,

    CONSTRAINT "ProgramStar_pkey" PRIMARY KEY ("pseudonymizedId","programId")
);

-- AddForeignKey
ALTER TABLE "ProgramStar" ADD CONSTRAINT "ProgramStar_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
