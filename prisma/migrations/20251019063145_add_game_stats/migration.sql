-- CreateTable
CREATE TABLE `GameStat` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `gameType` ENUM('SUDOKU', 'CARO', 'PUZZLE', 'RUBIK') NOT NULL,
    `totalGames` INTEGER NOT NULL DEFAULT 0,
    `totalWins` INTEGER NOT NULL DEFAULT 0,
    `totalLosses` INTEGER NOT NULL DEFAULT 0,
    `totalDraws` INTEGER NOT NULL DEFAULT 0,
    `totalPoints` INTEGER NOT NULL DEFAULT 0,
    `totalDurationMs` INTEGER NOT NULL DEFAULT 0,
    `bestScore` INTEGER NULL,
    `bestDurationMs` INTEGER NULL,
    `currentWinStreak` INTEGER NOT NULL DEFAULT 0,
    `longestWinStreak` INTEGER NOT NULL DEFAULT 0,
    `lastPlayedAt` DATETIME(3) NULL,
    `meta` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `GameStat_userId_idx`(`userId`),
    UNIQUE INDEX `GameStat_userId_gameType_key`(`userId`, `gameType`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `GameStat` ADD CONSTRAINT `GameStat_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
