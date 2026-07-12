-- CreateTable
CREATE TABLE "TransferOffer" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "buyerTeamId" INTEGER NOT NULL,
    "playerId" INTEGER NOT NULL,
    "sellerTeamId" INTEGER NOT NULL,
    "offerValue" REAL NOT NULL,
    "counterValue" REAL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_CLUB',
    "agreedValue" REAL,
    "wage" REAL,
    "contractYears" INTEGER,
    "createdAtGame" DATETIME NOT NULL,
    "lockUntil" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
