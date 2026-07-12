-- CreateTable
CREATE TABLE "TeamTactics" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "teamId" INTEGER NOT NULL,
    "formation" TEXT NOT NULL DEFAULT '4-3-3',
    "lineupJson" TEXT NOT NULL DEFAULT '[]',
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "TeamTactics_teamId_key" ON "TeamTactics"("teamId");
