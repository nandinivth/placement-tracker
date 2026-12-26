import { randomBytes, scryptSync } from "node:crypto";
import { formatCompensation, type JobType, type Stage } from "@tracker/shared";
import { eq } from "drizzle-orm";
import { db, pool } from "./index";
import { applicationEvents, applications, notificationLogs, statusHistory, users } from "./schema";

const DAY = 86_400_000;
const now = Date.now();
const fromNow = (days: number) => new Date(now + days * DAY);
const EMAIL = "aarav.sharma@example.com";

function hashPassword(password: string): string {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${scryptSync(password, salt, 64).toString("hex")}`;
}

type Row = [
  company: string, role: string, jobType: JobType, amount: number, location: string,
  mode: "Onsite" | "Hybrid" | "Remote", portal: string, stage: Stage,
  priority: "Low" | "Medium" | "High", appliedDaysAgo: number | null, note: string,
];

// Sample data only: packages, stages and dates are illustrative.
const rows: Row[] = [
  ["Google", "Software Engineering Intern", "Internship", 125000, "Bengaluru", "Hybrid", "Careers Page", "Wishlist", "High", null, "Revise graphs and DP before applying."],
  ["Atlassian", "Associate Software Engineer", "Full-Time", 32, "Bengaluru", "Remote", "LinkedIn", "Wishlist", "Medium", null, "Ask a senior for a referral."],
  ["Flipkart", "SDE-1", "Full-Time", 26.5, "Bengaluru", "Hybrid", "Unstop", "Applied", "High", 5, "Applied through a campus challenge."],
  ["TCS", "Digital Engineer", "Full-Time", 7, "Pune", "Onsite", "TCS NextStep", "Applied", "Low", 12, "Backup option."],
  ["Razorpay", "Backend Engineering Intern", "Internship", 60000, "Bengaluru", "Hybrid", "Instahyre", "OA", "High", 9, "OA covers DSA and SQL."],
  ["Infosys", "Specialist Programmer", "Full-Time", 9.5, "Hyderabad", "Onsite", "Campus Placement Cell", "OA", "Medium", 8, "Three coding questions."],
  ["Zoho", "Software Developer", "Full-Time", 8.4, "Chennai", "Onsite", "Campus Placement Cell", "Technical", "Medium", 18, "Prepare OOP and a machine coding round."],
  ["PhonePe", "Software Engineer", "Full-Time", 24, "Pune", "Hybrid", "Referral", "Technical", "High", 21, "Low-level design round next."],
  ["Swiggy", "SDE Intern", "Internship", 50000, "Bengaluru", "Hybrid", "Internshala", "HR", "High", 30, "Cleared two technical rounds."],
  ["Deloitte USI", "Analyst", "Full-Time", 7.6, "Hyderabad", "Hybrid", "Campus Placement Cell", "Offer", "Medium", 45, "Offer received; check the joining date."],
  ["Amazon", "SDE-1 (Pre-Placement Offer)", "PPO", 44, "Hyderabad", "Onsite", "Internship Conversion", "Offer", "High", 60, "PPO after summer internship."],
  ["Wipro", "Project Engineer", "Full-Time", 3.5, "Pune", "Onsite", "Superset", "Rejected", "Low", 40, "Did not clear the communication round."],
];

const paths: Record<Stage, Stage[]> = {
  Wishlist: ["Wishlist"],
  Applied: ["Wishlist", "Applied"],
  OA: ["Wishlist", "Applied", "OA"],
  Technical: ["Wishlist", "Applied", "OA", "Technical"],
  HR: ["Wishlist", "Applied", "OA", "Technical", "HR"],
  Offer: ["Wishlist", "Applied", "OA", "Technical", "HR", "Offer"],
  Rejected: ["Wishlist", "Applied", "OA", "Technical", "Rejected"],
};

async function seed(): Promise<void> {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed in production");

  await db.transaction(async (tx) => {
    // Re-running replaces only the demo user; cascades remove that user's records.
    await tx.delete(users).where(eq(users.email, EMAIL));

    const [user] = await tx.insert(users).values({
      name: "Aarav Sharma",
      email: EMAIL,
      passwordHash: hashPassword(process.env.SEED_USER_PASSWORD || "Placement@123"),
      targetRole: "Software Development Engineer",
      targetCtcLpa: 18,
    }).returning();

    const positions = new Map<Stage, number>();

    for (const [companyName, roleTitle, jobType, amount, location, workMode, sourcePortal, stage, priority, ago, notes] of rows) {
      const positionIndex = (positions.get(stage) ?? 0) + 1024;
      positions.set(stage, positionIndex);
      const path = paths[stage];
      const start = ago === null ? -2 : -(ago + 2);
      const appliedAt = ago === null ? null : fromNow(-ago);

      const [app] = await tx.insert(applications).values({
        userId: user.id, companyName, roleTitle, jobType, ctcOrStipend: amount, location, workMode,
        sourcePortal, stage, priority, notes, positionIndex,
        applyUrl: `https://example.com/jobs/${companyName.toLowerCase().replace(/\W+/g, "-")}`,
        appliedDate: appliedAt?.toISOString().slice(0, 10) ?? null,
        deadlineAt: stage === "Wishlist" ? fromNow(7) : null,
        createdAt: fromNow(start),
      }).returning();

      await tx.insert(statusHistory).values(path.map((toStage, i) => ({
        applicationId: app.id,
        fromStage: i === 0 ? null : path[i - 1],
        toStage,
        // Entry 0 is creation, entry 1 the application date; later ones are spread up to yesterday.
        changedAt: i === 0 ? fromNow(start)
          : i === 1 ? appliedAt!
          : new Date(appliedAt!.getTime() + ((i - 1) / (path.length - 2)) * (fromNow(-1).getTime() - appliedAt!.getTime())),
      })));

      if (["Wishlist", "OA", "Technical", "HR"].includes(stage)) {
        const [event] = await tx.insert(applicationEvents).values({
          applicationId: app.id,
          userId: user.id,
          eventType: stage === "Wishlist" ? "Deadline" : stage === "OA" ? "OA" : "Interview",
          title: stage === "Wishlist" ? `${companyName}: application deadline` : `${companyName}: ${stage} round`,
          scheduledAt: stage === "Wishlist" ? fromNow(7) : fromNow(positionIndex / 1024 + 1),
          reminderOffsetHours: 24,
        }).returning();

        if (stage === "OA") {
          await tx.insert(notificationLogs).values({
            userId: user.id, eventId: event.id, channel: "Email", status: "Pending",
          });
        }
      }
    }
  });

  console.log(`Seeded ${rows.length} applications for ${EMAIL}`);
  for (const r of rows) console.log(`  ${r[7].padEnd(10)} ${r[0].padEnd(13)} ${formatCompensation(r[3], r[2])}`);
}

try {
  await seed();
} catch (error) {
  console.error("Seed failed:", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
