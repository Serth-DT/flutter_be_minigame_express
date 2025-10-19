import { PrismaClient, GameType } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  await Promise.all([
    prisma.game.upsert({
      where: { type: GameType.SUDOKU },
      update: {},
      create: { type: GameType.SUDOKU }
    }),
    prisma.game.upsert({
      where: { type: GameType.CARO },
      update: {},
      create: { type: GameType.CARO }
    }),
    prisma.game.upsert({
      where: { type: GameType.PUZZLE },
      update: {},
      create: { type: GameType.PUZZLE }
    }),
    prisma.game.upsert({
      where: { type: GameType.RUBIK },
      update: {},
      create: { type: GameType.RUBIK }
    })
  ]);

  console.log('Seed completed: game catalog ensured.');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
