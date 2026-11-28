import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const badges = [
    [
      "first_interview",
      "First Interview",
      "Completed your first interview.",
      100,
    ],
    [
      "interview-starter",
      "Interview Starter",
      "Completed five interviews.",
      150,
    ],
    ["dsa-builder", "DSA Builder", "Solved 25 coding problems.", 150],
    [
      "resume-ready",
      "Resume Ready",
      "Achieved a resume analysis score of 85 or higher.",
      100,
    ],
    [
      "weekly-streak",
      "Weekly Streak",
      "Practiced on seven consecutive days.",
      100,
    ],
  ];
  for (const [key, name, description, xp] of badges) {
    await prisma.badge.upsert({
      where: { key },
      update: { name, description, xp },
      create: { key, name, description, xp },
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
