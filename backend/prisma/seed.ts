import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const services = [
    { key: "mechanic", nameEn: "Mechanic", nameAr: "ميكانيكي", basePrice: 150, pricePerKm: 0, description: "On-site mechanic repair" },
    { key: "tow", nameEn: "Tow Truck", nameAr: "ونش", basePrice: 200, pricePerKm: 15, description: "Tow your vehicle" },
    { key: "tow_fix", nameEn: "Tow and Fix", nameAr: "ونش وإصلاح", basePrice: 250, pricePerKm: 15, description: "Tow to the nearest mechanic workshop" },
    { key: "road_help", nameEn: "Road Help", nameAr: "مساعدة على الطريق", basePrice: 0, pricePerKm: 0, description: "Community road help between drivers" },
  ];
  for (const s of services) {
    await prisma.serviceType.upsert({ where: { key: s.key }, create: s, update: { ...s, isActive: true } });
  }
  await prisma.serviceType.updateMany({ where: { key: "transfer" }, data: { isActive: false } });

  const rewards = [
    { nameEn: "EGP 50 off any mechanic service", nameAr: "خصم 50 جنيه على خدمة الميكانيكي", description: "Use at any Rafeek partner mechanic workshop.", pointsCost: 100 },
    { nameEn: "10% off at partner car parts shops", nameAr: "خصم 10% في محلات قطع الغيار", description: "Discount on parts and accessories at partner shops.", pointsCost: 150 },
    { nameEn: "Free oil change", nameAr: "تغيير زيت مجاني", description: "Free oil change at a partner workshop.", pointsCost: 300 },
    { nameEn: "EGP 150 car parts voucher", nameAr: "قسيمة قطع غيار بقيمة 150 جنيه", description: "Spend on parts at partner car parts shops.", pointsCost: 400 },
    { nameEn: "20% off brake pads + free inspection", nameAr: "خصم 20% على تيل الفرامل مع فحص مجاني", description: "At partner mechanic workshops.", pointsCost: 500 },
  ];
  await prisma.rewardsCatalog.deleteMany({});
  for (const r of rewards) {
    await prisma.rewardsCatalog.create({ data: r });
  }

  const pass = await bcrypt.hash("Password123", 12);
  const until = new Date();
  until.setMonth(until.getMonth() + 1);

  await prisma.user.upsert({
    where: { email: "admin@rafeek.app" },
    update: {},
    create: {
      email: "admin@rafeek.app", username: "admin", fullName: "Rafeek Admin", passwordHash: pass,
      role: "admin", accountStatus: "active", kycStatus: "approved", emailVerified: true,
      preference: { create: {} }, pointsBalance: { create: {} },
    },
  });

  await prisma.user.upsert({
    where: { email: "customer@rafeek.app" },
    update: { plan: "pro", proUntil: until },
    create: {
      email: "customer@rafeek.app", username: "customer", fullName: "Demo Customer", phoneNumber: "+201000000001",
      passwordHash: pass, role: "customer", accountStatus: "active", kycStatus: "approved", emailVerified: true,
      plan: "pro", proUntil: until, lastLat: 30.0444, lastLng: 31.2357,
      preference: { create: {} }, pointsBalance: { create: { currentBalance: 120, lifetimeEarned: 120 } },
    },
  });

  await prisma.user.upsert({
    where: { email: "customer2@rafeek.app" },
    update: { lastLat: 30.048, lastLng: 31.238 },
    create: {
      email: "customer2@rafeek.app", username: "customer2", fullName: "Sara Customer", phoneNumber: "+201000000004",
      passwordHash: pass, role: "customer", accountStatus: "active", kycStatus: "approved", emailVerified: true,
      lastLat: 30.048, lastLng: 31.238,
      preference: { create: {} }, pointsBalance: { create: {} },
    },
  });

  await prisma.user.upsert({
    where: { email: "driver@rafeek.app" },
    update: { isOnline: true, lastLat: 30.05, lastLng: 31.24 },
    create: {
      email: "driver@rafeek.app", username: "driver", fullName: "Demo Driver", phoneNumber: "+201000000002",
      passwordHash: pass, role: "driver", employeeType: "driver", accountStatus: "active", kycStatus: "approved",
      emailVerified: true, isOnline: true, lastLat: 30.05, lastLng: 31.24, avgRating: 4.8, ratingCount: 20,
      preference: { create: {} }, pointsBalance: { create: {} },
    },
  });

  await prisma.user.upsert({
    where: { email: "mechanic@rafeek.app" },
    update: { isOnline: true, lastLat: 30.046, lastLng: 31.238 },
    create: {
      email: "mechanic@rafeek.app", username: "mechanic", fullName: "Demo Mechanic", phoneNumber: "+201000000003",
      passwordHash: pass, role: "mechanic", employeeType: "mechanic", accountStatus: "active", kycStatus: "approved",
      emailVerified: true, isOnline: true, lastLat: 30.046, lastLng: 31.238, avgRating: 4.9, ratingCount: 15,
      preference: { create: {} }, pointsBalance: { create: {} },
    },
  });

  console.log("Seed complete. Services: mechanic, tow, tow_fix, road_help. Transfer deactivated.");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });