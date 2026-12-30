import { pathToFileURL } from "node:url";
import { hashPassword } from "better-auth/crypto";
import { ObjectId, type Db, type Document } from "mongodb";
import { env } from "../config/env.js";
import {
  ACTIVE_JOB_STATUSES,
  JOB_STATUS,
  PAYMENT_STATUS,
  type JobStatus,
  type ServiceApprovalStatus,
  type ServiceCategory,
  type ServiceMode,
  type UserRole,
} from "../constants/business.constants.js";
import { APP_COLLECTIONS } from "../database/collections.js";
import {
  closeDatabase,
  connectDatabase,
} from "../database/mongodb.js";
import { ensureBookingIndexes } from "../services/booking.service.js";
import { ensurePaymentIndexes } from "../services/payment.service.js";

/**
 * Idempotent demo seed for FixMate.
 *
 * - Non-destructive: never drops collections or deletes existing data.
 * - Every seeded document carries a stable natural key (`email` for users,
 *   `seedKey` for services/bookings) and is inserted with `$setOnInsert`, so
 *   re-running the script does not duplicate or overwrite user changes.
 * - BetterAuth-compatible: creates the `user` document with an ObjectId and a
 *   linked `account` document (`providerId: "credential"`) using BetterAuth's
 *   own password hashing.
 * - No payment records are seeded. Paid payments can only be created by the
 *   server after verified Stripe Checkout fulfillment; one completed unpaid
 *   booking is provided for testing the real Stripe test-mode flow.
 */


const DEMO_USERS: ReadonlyArray<{
  key: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  area: string;
  bio: string;
}> = [
  {
    key: "admin",
    name: "Avery Morgan",
    email: "admin@fixmate.demo",
    role: "admin",
    phone: "+1 (555) 010-1000",
    area: "Central District",
    bio: "FixMate platform administrator reviewing service quality, users, bookings and payments.",
  },
  {
    key: "tech1",
    name: "Daniel Reyes",
    email: "daniel.tech@fixmate.demo",
    role: "technician",
    phone: "+1 (555) 010-2001",
    area: "Northside & Downtown",
    bio: "Certified appliance technician with 11 years of experience in air conditioning, refrigeration, laundry appliances and home electrical systems.",
  },
  {
    key: "tech2",
    name: "Priya Nair",
    email: "priya.tech@fixmate.demo",
    role: "technician",
    phone: "+1 (555) 010-2002",
    area: "Downtown & Riverside",
    bio: "Board-level repair specialist for smartphones, laptops, televisions and smart home devices, focused on clear diagnostics and same-week turnarounds.",
  },
  {
    key: "customer1",
    name: "Jordan Lee",
    email: "jordan.customer@fixmate.demo",
    role: "customer",
    phone: "+1 (555) 010-3001",
    area: "Riverside",
    bio: "Homeowner who books trusted repairs for smart devices and household appliances.",
  },
  {
    key: "customer2",
    name: "Sofia Martinez",
    email: "sofia.customer@fixmate.demo",
    role: "customer",
    phone: "+1 (555) 010-3002",
    area: "Northside",
    bio: "Apartment resident looking after electronics, appliances and home electrical safety.",
  },
];

interface SeedService {
  seedKey: string;
  technicianKey: "tech1" | "tech2";
  title: string;
  category: ServiceCategory;
  description: string;
  image: string;
  basePrice: number;
  estimatedDuration: string;
  serviceMode: ServiceMode;
  serviceArea: string;
  approvalStatus: ServiceApprovalStatus;
  isAvailable: boolean;
}

// Curated Unsplash repair photography. Each URL was visually checked for
// relevance before use so no two public services share an unrelated image.
const IMAGES = {
  smartphone:
    "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=1200&q=80",
  phoneRepair:
    "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?auto=format&fit=crop&w=1200&q=80",
  circuitBoard:
    "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80",
  soldering:
    "https://images.unsplash.com/photo-1563770660941-20978e870e26?auto=format&fit=crop&w=1200&q=80",
  laptopDesk:
    "https://images.unsplash.com/photo-1593642632823-8f785ba67e45?auto=format&fit=crop&w=1200&q=80",
  desktopPc:
    "https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=1200&q=80",
  ventCleaning:
    "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=1200&q=80",
  pipesValves:
    "https://images.unsplash.com/photo-1607472586893-edb57bdc0e39?auto=format&fit=crop&w=1200&q=80",
  fridgeGreen:
    "https://images.unsplash.com/photo-1571175443880-49e1d25b2bc5?auto=format&fit=crop&w=1200&q=80",
  fridgeSteel:
    "https://images.unsplash.com/photo-1584568694244-14fbdf83bd30?auto=format&fit=crop&w=1200&q=80",
  tv:
    "https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?auto=format&fit=crop&w=1200&q=80",
  tvSetup:
    "https://images.unsplash.com/photo-1593784991095-a205069470b6?auto=format&fit=crop&w=1200&q=80",
  washer:
    "https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?auto=format&fit=crop&w=1200&q=80",
  washerDrum:
    "https://images.unsplash.com/photo-1610557892470-55d9e80c0bce?auto=format&fit=crop&w=1200&q=80",
  tools:
    "https://images.unsplash.com/photo-1581244277943-fe4a9c777189?auto=format&fit=crop&w=1200&q=80",
  electrical:
    "https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=1200&q=80",
  breakerPanel:
    "https://images.unsplash.com/photo-1621905251918-48416bd8575a?auto=format&fit=crop&w=1200&q=80",
} as const;

const SEED_SERVICES: readonly SeedService[] = [
  // Smartphone (3 approved/available)
  {
    seedKey: "service:smartphone-screen-replacement",
    technicianKey: "tech2",
    title: "Smartphone Screen Replacement",
    category: "Smartphone",
    description:
      "Cracked or unresponsive display? We replace the front glass and LCD/OLED assembly with a quality-tested panel, then verify touch response, cameras and face unlock before handover.",
    image: IMAGES.smartphone,
    basePrice: 89,
    estimatedDuration: "45-60 minutes",
    serviceMode: "Shop Drop-off",
    serviceArea: "Downtown & Riverside",
    approvalStatus: "approved",
    isAvailable: true,
  },
  {
    seedKey: "service:smartphone-battery-replacement",
    technicianKey: "tech2",
    title: "Smartphone Battery Replacement",
    category: "Smartphone",
    description:
      "Phone draining fast or shutting down unexpectedly? We run a battery health check, replace the cell with a verified battery and confirm safe charging and normal power delivery.",
    image: IMAGES.phoneRepair,
    basePrice: 59,
    estimatedDuration: "30-45 minutes",
    serviceMode: "Shop Drop-off",
    serviceArea: "Downtown & Riverside",
    approvalStatus: "approved",
    isAvailable: true,
  },
  {
    seedKey: "service:smartphone-charging-port-repair",
    technicianKey: "tech2",
    title: "Smartphone Charging Port Repair",
    category: "Smartphone",
    description:
      "Loose cables, slow charging or no connection? We inspect the charging port for debris or damage, clean or replace the port module and test fast charging and data transfer.",
    image: IMAGES.circuitBoard,
    basePrice: 49,
    estimatedDuration: "45-90 minutes",
    serviceMode: "Shop Drop-off",
    serviceArea: "Downtown & Riverside",
    approvalStatus: "approved",
    isAvailable: true,
  },
  // Laptop & PC (3 approved/available)
  {
    seedKey: "service:laptop-motherboard-repair",
    technicianKey: "tech2",
    title: "Laptop Motherboard Diagnostics & Repair",
    category: "Laptop & PC",
    description:
      "No power, random shutdowns or liquid damage? We perform board-level diagnostics, repair or replace faulty power circuits and run a full stability test before returning your laptop.",
    image: IMAGES.soldering,
    basePrice: 149,
    estimatedDuration: "1-2 business days",
    serviceMode: "Shop Drop-off",
    serviceArea: "Downtown & Riverside",
    approvalStatus: "approved",
    isAvailable: true,
  },
  {
    seedKey: "service:laptop-ssd-upgrade",
    technicianKey: "tech2",
    title: "SSD Upgrade & OS Migration",
    category: "Laptop & PC",
    description:
      "Speed up an aging computer with a solid-state drive. We clone your existing operating system and files where possible, install the SSD and confirm boot speed and drive health.",
    image: IMAGES.laptopDesk,
    basePrice: 99,
    estimatedDuration: "1-2 hours",
    serviceMode: "Shop Drop-off",
    serviceArea: "Downtown & Riverside",
    approvalStatus: "approved",
    isAvailable: true,
  },
  {
    seedKey: "service:pc-tuneup-virus-removal",
    technicianKey: "tech2",
    title: "Desktop PC Tune-up & Virus Removal",
    category: "Laptop & PC",
    description:
      "Slow startup, pop-ups or suspected malware? We scan and remove threats, clean temporary files, update drivers and tune startup apps so your desktop runs smoothly again.",
    image: IMAGES.desktopPc,
    basePrice: 79,
    estimatedDuration: "1-2 hours",
    serviceMode: "Home Visit",
    serviceArea: "Downtown & Riverside",
    approvalStatus: "approved",
    isAvailable: true,
  },
  // AC (2 approved/available)
  {
    seedKey: "service:ac-deep-clean",
    technicianKey: "tech1",
    title: "AC Deep Clean & Service",
    category: "AC",
    description:
      "Seasonal maintenance for split and window air conditioners. We wash filters and coils, clear the drain line, check refrigerant pressure and verify cooling performance.",
    image: IMAGES.ventCleaning,
    basePrice: 79,
    estimatedDuration: "60-90 minutes",
    serviceMode: "Home Visit",
    serviceArea: "Northside & Downtown",
    approvalStatus: "approved",
    isAvailable: true,
  },
  {
    seedKey: "service:ac-gas-refill-cooling-repair",
    technicianKey: "tech1",
    title: "AC Gas Refill & Cooling Repair",
    category: "AC",
    description:
      "AC blowing warm air? We leak-test the system, repair accessible pipe joints, recharge refrigerant to manufacturer specifications and measure supply-air temperature after service.",
    image: IMAGES.pipesValves,
    basePrice: 129,
    estimatedDuration: "90-120 minutes",
    serviceMode: "Home Visit",
    serviceArea: "Northside & Downtown",
    approvalStatus: "approved",
    isAvailable: true,
  },
  // Refrigerator (2 approved/available)
  {
    seedKey: "service:refrigerator-not-cooling",
    technicianKey: "tech1",
    title: "Refrigerator Not Cooling Repair",
    category: "Refrigerator",
    description:
      "Warm fridge or freezer? We inspect the thermostat, defrost system, evaporator fan and compressor start components, explain the fault and carry out the agreed repair in one visit.",
    image: IMAGES.fridgeGreen,
    basePrice: 109,
    estimatedDuration: "60-120 minutes",
    serviceMode: "Home Visit",
    serviceArea: "Northside & Downtown",
    approvalStatus: "approved",
    isAvailable: true,
  },
  {
    seedKey: "service:refrigerator-compressor-check",
    technicianKey: "tech1",
    title: "Refrigerator Compressor & Thermostat Check",
    category: "Refrigerator",
    description:
      "Frequent cycling, loud humming or uneven cooling? We test compressor windings, relays and thermostat calibration, then recommend the most cost-effective repair or replacement.",
    image: IMAGES.fridgeSteel,
    basePrice: 89,
    estimatedDuration: "60-90 minutes",
    serviceMode: "Home Visit",
    serviceArea: "Northside & Downtown",
    approvalStatus: "approved",
    isAvailable: true,
  },
  // TV (2 approved/available)
  {
    seedKey: "service:led-tv-backlight-repair",
    technicianKey: "tech2",
    title: "LED TV Backlight & Panel Repair",
    category: "TV",
    description:
      "Dim picture, dark half-screen or no backlight? We bench-test the power board and LED strips, replace faulty backlights and verify uniform brightness and colour across the panel.",
    image: IMAGES.tv,
    basePrice: 139,
    estimatedDuration: "2-3 hours",
    serviceMode: "Shop Drop-off",
    serviceArea: "Downtown & Riverside",
    approvalStatus: "approved",
    isAvailable: true,
  },
  {
    seedKey: "service:smart-tv-setup-board-repair",
    technicianKey: "tech2",
    title: "Smart TV Setup & Main Board Repair",
    category: "TV",
    description:
      "TV not turning on or apps failing? We diagnose the main board and power supply, complete streaming and Wi-Fi setup where needed and confirm remote and input functions.",
    image: IMAGES.tvSetup,
    basePrice: 89,
    estimatedDuration: "60-90 minutes",
    serviceMode: "Home Visit",
    serviceArea: "Downtown & Riverside",
    approvalStatus: "approved",
    isAvailable: true,
  },
  // Washing Machine (2 approved/available)
  {
    seedKey: "service:washing-machine-drain-pump",
    technicianKey: "tech2",
    title: "Washing Machine Drain Pump Replacement",
    category: "Washing Machine",
    description:
      "Washer not draining or stopping before the spin cycle? We clear the filter and hose, test the pump and replace a failed drain pump so your laundry cycle completes normally.",
    image: IMAGES.washer,
    basePrice: 99,
    estimatedDuration: "60-90 minutes",
    serviceMode: "Home Visit",
    serviceArea: "Downtown & Riverside",
    approvalStatus: "approved",
    isAvailable: true,
  },
  {
    seedKey: "service:washer-drum-bearing-repair",
    technicianKey: "tech1",
    title: "Front-Load Washer Drum & Bearing Repair",
    category: "Washing Machine",
    description:
      "Loud rumbling during the spin cycle usually points to worn drum bearings or a damaged spider. We dismantle the drum, replace the bearing and seal kit and test for leaks and vibration.",
    image: IMAGES.tools,
    basePrice: 179,
    estimatedDuration: "2-4 hours",
    serviceMode: "Home Visit",
    serviceArea: "Northside & Downtown",
    approvalStatus: "approved",
    isAvailable: true,
  },
  // Electrical (2 approved/available)
  {
    seedKey: "service:ceiling-fan-light-installation",
    technicianKey: "tech1",
    title: "Ceiling Fan & Light Fixture Installation",
    category: "Electrical",
    description:
      "Professional installation of ceiling fans, pendant lights and smart switches. We verify the junction box and wiring, mount the fixture securely and test controls and grounding.",
    image: IMAGES.electrical,
    basePrice: 69,
    estimatedDuration: "45-90 minutes",
    serviceMode: "Home Visit",
    serviceArea: "Northside & Downtown",
    approvalStatus: "approved",
    isAvailable: true,
  },
  {
    seedKey: "service:circuit-breaker-inspection",
    technicianKey: "tech1",
    title: "Circuit Breaker & Home Wiring Inspection",
    category: "Electrical",
    description:
      "Tripping breakers or flickering lights? We inspect the panel, test outlets and switches for loose connections or overheating and document any repairs needed for safe operation.",
    image: IMAGES.breakerPanel,
    basePrice: 119,
    estimatedDuration: "60-120 minutes",
    serviceMode: "Home Visit",
    serviceArea: "Northside & Downtown",
    approvalStatus: "approved",
    isAvailable: true,
  },
  // Admin moderation demo: pending and rejected services
  {
    seedKey: "service:smartphone-camera-lens-replacement",
    technicianKey: "tech2",
    title: "Smartphone Camera Lens Replacement",
    category: "Smartphone",
    description:
      "Scratched or cracked rear camera glass? We replace the lens cover and test photo focus, flash and video stabilization. This listing is awaiting admin approval as a demo.",
    image: IMAGES.phoneRepair,
    basePrice: 79,
    estimatedDuration: "60-90 minutes",
    serviceMode: "Shop Drop-off",
    serviceArea: "Downtown & Riverside",
    approvalStatus: "pending",
    isAvailable: true,
  },
  {
    seedKey: "service:ac-duct-cleaning",
    technicianKey: "tech1",
    title: "AC Duct Cleaning & Sanitization",
    category: "AC",
    description:
      "Dust and odour removal for accessible AC duct runs, including vacuuming, antimicrobial treatment and airflow check. This listing is awaiting admin approval as a demo.",
    image: IMAGES.ventCleaning,
    basePrice: 99,
    estimatedDuration: "90-120 minutes",
    serviceMode: "Home Visit",
    serviceArea: "Northside & Downtown",
    approvalStatus: "pending",
    isAvailable: true,
  },
  {
    seedKey: "service:washing-machine-motor-rewinding",
    technicianKey: "tech1",
    title: "Washing Machine Motor Rewinding",
    category: "Washing Machine",
    description:
      "Legacy washer motor rewinding service. This listing is intentionally shown as rejected for administrator moderation demonstration purposes.",
    image: IMAGES.washerDrum,
    basePrice: 159,
    estimatedDuration: "2-3 business days",
    serviceMode: "Shop Drop-off",
    serviceArea: "Northside & Downtown",
    approvalStatus: "rejected",
    isAvailable: false,
  },
];

interface SeedBooking {
  seedKey: string;
  serviceKey: string;
  customerKey: "customer1" | "customer2";
  status: JobStatus;
  finalAmountDelta?: number;
  preferredDateOffsetDays: number;
  createdAtOffsetDays: number;
  address: string;
  problemDescription: string;
}

const SEED_BOOKINGS: readonly SeedBooking[] = [
  {
    seedKey: "booking:jordan:smartphone-screen-replacement:completed-unpaid",
    serviceKey: "service:smartphone-screen-replacement",
    customerKey: "customer1",
    status: JOB_STATUS.COMPLETED,
    finalAmountDelta: 5.5,
    preferredDateOffsetDays: -6,
    createdAtOffsetDays: 9,
    address: "214 Riverside Avenue, Apt 5B, Riverside",
    problemDescription:
      "The screen cracked after a drop and the touch digitizer no longer responds along the right edge.",
  },
  {
    seedKey: "booking:jordan:laptop-ssd-upgrade:requested",
    serviceKey: "service:laptop-ssd-upgrade",
    customerKey: "customer1",
    status: JOB_STATUS.REQUESTED,
    preferredDateOffsetDays: 3,
    createdAtOffsetDays: 1,
    address: "214 Riverside Avenue, Apt 5B, Riverside",
    problemDescription:
      "Laptop takes several minutes to boot and feels very slow when opening work documents and browser tabs.",
  },
  {
    seedKey: "booking:jordan:ac-deep-clean:accepted",
    serviceKey: "service:ac-deep-clean",
    customerKey: "customer1",
    status: JOB_STATUS.ACCEPTED,
    preferredDateOffsetDays: 2,
    createdAtOffsetDays: 2,
    address: "214 Riverside Avenue, Apt 5B, Riverside",
    problemDescription:
      "Bedroom split AC smells musty and cools weakly. It has not been serviced since last summer.",
  },
  {
    seedKey: "booking:jordan:refrigerator-not-cooling:in-progress",
    serviceKey: "service:refrigerator-not-cooling",
    customerKey: "customer1",
    status: JOB_STATUS.IN_PROGRESS,
    preferredDateOffsetDays: 1,
    createdAtOffsetDays: 3,
    address: "214 Riverside Avenue, Apt 5B, Riverside",
    problemDescription:
      "The lower refrigerator compartment is warm while the freezer still works. Fan noise started yesterday.",
  },
  {
    seedKey: "booking:sofia:led-tv-backlight-repair:rejected",
    serviceKey: "service:led-tv-backlight-repair",
    customerKey: "customer2",
    status: JOB_STATUS.REJECTED,
    preferredDateOffsetDays: -4,
    createdAtOffsetDays: 8,
    address: "77 Northside Lane, Unit 12, Northside",
    problemDescription:
      "The 55-inch TV turns on with sound but the screen stays dark. The backlight appears to be failing.",
  },
  {
    seedKey: "booking:sofia:washing-machine-drain-pump:cancelled",
    serviceKey: "service:washing-machine-drain-pump",
    customerKey: "customer2",
    status: JOB_STATUS.CANCELLED,
    preferredDateOffsetDays: 1,
    createdAtOffsetDays: 2,
    address: "77 Northside Lane, Unit 12, Northside",
    problemDescription:
      "The washing machine stops with water left in the drum and will not finish the drain cycle.",
  },
  {
    seedKey: "booking:sofia:circuit-breaker-inspection:completed-unpaid",
    serviceKey: "service:circuit-breaker-inspection",
    customerKey: "customer2",
    status: JOB_STATUS.COMPLETED,
    finalAmountDelta: 5.99,
    preferredDateOffsetDays: -9,
    createdAtOffsetDays: 12,
    address: "77 Northside Lane, Unit 12, Northside",
    problemDescription:
      "Kitchen circuit breaker trips whenever the microwave and kettle run together. Needs a safety inspection.",
  },
  {
    seedKey: "booking:sofia:smart-tv-setup-board-repair:requested",
    serviceKey: "service:smart-tv-setup-board-repair",
    customerKey: "customer2",
    status: JOB_STATUS.REQUESTED,
    preferredDateOffsetDays: 4,
    createdAtOffsetDays: 1,
    address: "77 Northside Lane, Unit 12, Northside",
    problemDescription:
      "Living room smart TV loses its network connection and some streaming apps fail to launch after updates.",
  },
];

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addUtcDays(base: Date, days: number): Date {
  const copy = new Date(base.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

class SeedConfigurationError extends Error {}

function resolveDemoPassword(): string {
  const password = process.env.SEED_DEMO_PASSWORD;
  if (!password?.trim()) {
    throw new SeedConfigurationError("SEED_DEMO_PASSWORD is required.");
  }
  if (
    password.trim().length < 16 ||
    password.length > 128 ||
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !/[^A-Za-z0-9\s]/.test(password)
  ) {
    throw new SeedConfigurationError(
      "SEED_DEMO_PASSWORD must be 16-128 characters with uppercase, lowercase, a number and a symbol.",
    );
  }
  return password;
}

interface UserRef {
  id: ObjectId;
  name: string;
  email: string;
}

async function seedUsers(
  db: Db,
  password: string,
): Promise<Map<string, UserRef>> {
  const users = db.collection(APP_COLLECTIONS.USER);
  const accounts = db.collection("account");
  const passwordHash = await hashPassword(password);
  const refs = new Map<string, UserRef>();

  for (const [index, demo] of DEMO_USERS.entries()) {
    const now = new Date();
    const createdAt = new Date(now.getTime() - (DEMO_USERS.length - index) * 60000);
    let doc = await users.findOne({ email: demo.email });
    let userCreated = false;

    if (!doc) {
      const candidate: Document = {
        _id: new ObjectId(),
        name: demo.name,
        email: demo.email,
        emailVerified: true,
        image: null,
        role: demo.role,
        phone: demo.phone,
        area: demo.area,
        bio: demo.bio,
        createdAt,
        updatedAt: createdAt,
      };
      try {
        const result = await users.insertOne(candidate);
        doc = { ...candidate, _id: result.insertedId };
        userCreated = true;
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        doc = await users.findOne({ email: demo.email });
      }
    }

    if (!doc) {
      throw new Error(`Unable to create or find demo user ${demo.email}`);
    }

    const userId = doc._id instanceof ObjectId ? doc._id : new ObjectId(String(doc._id));
    const existingAccount = await accounts.findOne({
      $or: [
        { userId, providerId: "credential" },
        { accountId: userId.toHexString(), providerId: "credential" },
      ],
    });
    let accountCreated = false;

    if (!existingAccount) {
      try {
        await accounts.insertOne({
          _id: new ObjectId(),
          accountId: userId.toHexString(),
          providerId: "credential",
          userId,
          password: passwordHash,
          createdAt,
          updatedAt: createdAt,
        });
        accountCreated = true;
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
      }
    }

    refs.set(demo.key, {
      id: userId,
      name: String(doc.name ?? demo.name),
      email: String(doc.email ?? demo.email),
    });

    const action = userCreated
      ? "created"
      : accountCreated
        ? "existing user, credential account created"
        : "exists (unchanged)";
    console.log(`  user ${index + 1} [${demo.role}] -> ${action}`);
  }

  return refs;
}

async function seedServices(
  db: Db,
  users: Map<string, UserRef>,
): Promise<Map<string, { id: ObjectId; doc: SeedService; technician: UserRef }>> {
  const services = db.collection(APP_COLLECTIONS.SERVICES);
  const refs = new Map<
    string,
    { id: ObjectId; doc: SeedService; technician: UserRef }
  >();
  const baseNow = new Date();

  for (const [index, service] of SEED_SERVICES.entries()) {
    const technician = users.get(service.technicianKey);
    if (!technician) {
      throw new Error(`Missing seeded technician ${service.technicianKey}`);
    }

    const createdAt = new Date(baseNow.getTime() - (index + 1) * 60000);
    const existing = await services.findOne({ seedKey: service.seedKey });
    let id: ObjectId;
    let created = false;

    if (existing) {
      id =
        existing._id instanceof ObjectId
          ? existing._id
          : new ObjectId(String(existing._id));
    } else {
      const candidate: Document = {
        _id: new ObjectId(),
        seedKey: service.seedKey,
        title: service.title,
        category: service.category,
        description: service.description,
        image: service.image,
        basePrice: service.basePrice,
        estimatedDuration: service.estimatedDuration,
        serviceMode: service.serviceMode,
        serviceArea: service.serviceArea,
        technicianId: technician.id.toHexString(),
        technicianName: technician.name,
        technicianEmail: technician.email,
        approvalStatus: service.approvalStatus,
        isAvailable: service.isAvailable,
        currency: "USD",
        createdAt,
        updatedAt: createdAt,
      };
      const result = await services.insertOne(candidate);
      id = result.insertedId;
      created = true;
    }

    refs.set(service.seedKey, { id, doc: service, technician });
    console.log(
      `  service ${service.title} [${service.approvalStatus}${service.isAvailable ? ", available" : ", unavailable"}] -> ${created ? "created" : "exists (unchanged)"}`,
    );
  }

  return refs;
}

async function seedBookings(
  db: Db,
  users: Map<string, UserRef>,
  services: Map<string, { id: ObjectId; doc: SeedService; technician: UserRef }>,
): Promise<void> {
  const bookings = db.collection(APP_COLLECTIONS.BOOKINGS);
  const now = new Date();

  for (const booking of SEED_BOOKINGS) {
    const existing = await bookings.findOne({ seedKey: booking.seedKey });
    if (existing) {
      console.log(`  booking ${booking.seedKey} -> exists (unchanged)`);
      continue;
    }

    const service = services.get(booking.serviceKey);
    const customer = users.get(booking.customerKey);
    if (!service || !customer) {
      throw new Error(`Missing seed reference for booking ${booking.seedKey}`);
    }

    const finalAmount =
      Math.round(
        (service.doc.basePrice + (booking.finalAmountDelta ?? 0)) * 100,
      ) / 100;
    const createdAt = addUtcDays(now, -booking.createdAtOffsetDays);
    const updatedAt = new Date(
      Math.min(
        now.getTime(),
        createdAt.getTime() + Math.max(1, booking.createdAtOffsetDays) * 3600000,
      ),
    );
    const active = ACTIVE_JOB_STATUSES.includes(booking.status);

    const doc: Document = {
      seedKey: booking.seedKey,
      serviceId: service.id.toHexString(),
      serviceTitle: service.doc.title,
      serviceImage: service.doc.image,
      category: service.doc.category,
      basePrice: service.doc.basePrice,
      technicianId: service.technician.id.toHexString(),
      technicianName: service.technician.name,
      technicianEmail: service.technician.email,
      customerId: customer.id.toHexString(),
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone:
        DEMO_USERS.find((u) => u.key === booking.customerKey)?.phone ??
        "+1 (555) 010-3001",
      address: booking.address,
      preferredDate: toDateOnly(addUtcDays(now, booking.preferredDateOffsetDays)),
      problemDescription: booking.problemDescription,
      status: booking.status,
      finalAmount,
      paymentStatus: PAYMENT_STATUS.UNPAID,
      currency: "USD",
      createdAt,
      updatedAt,
      ...(active ? { activeKey: "active" } : {}),
    };

    try {
      await bookings.insertOne(doc);
      console.log(
        `  booking ${booking.seedKey} [${booking.status}, unpaid $${finalAmount.toFixed(2)}] -> created`,
      );
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        console.log(
          `  booking ${booking.seedKey} -> skipped (active booking already exists for this customer and service)`,
        );
        continue;
      }
      throw error;
    }
  }
}

let seedStage = "connect";

export async function runSeed(): Promise<void> {
  if (env.DB_NAME !== "fixmate") {
    throw new SeedConfigurationError("Seeding requires DB_NAME=fixmate.");
  }
  if (env.NODE_ENV === "production" && process.env.SEED_ALLOW_PRODUCTION !== "true") {
    throw new SeedConfigurationError(
      "Refusing to seed demo data with NODE_ENV=production. Set SEED_ALLOW_PRODUCTION=true only for an intentional demo environment.",
    );
  }

  const password = resolveDemoPassword();

  console.log("[seed] Connecting to database...");
  const db = await connectDatabase();
  if (db.databaseName !== "fixmate") throw new SeedConfigurationError("Unexpected seed database.");

  console.log("[seed] Ensuring booking and payment indexes...");
  seedStage = "indexes";
  await ensureBookingIndexes();
  await ensurePaymentIndexes();

  console.log("[seed] Seeding demo users (BetterAuth-compatible)...");
  seedStage = "users";
  const users = await seedUsers(db, password);

  console.log("[seed] Seeding demo services...");
  seedStage = "services";
  const services = await seedServices(db, users);

  console.log("[seed] Seeding demo bookings...");
  seedStage = "bookings";
  await seedBookings(db, users, services);

  seedStage = "counts";
  const expected = [
    [APP_COLLECTIONS.USER, "email", DEMO_USERS.map((user) => user.email)],
    [APP_COLLECTIONS.SERVICES, "seedKey", SEED_SERVICES.map((service) => service.seedKey)],
    [APP_COLLECTIONS.BOOKINGS, "seedKey", SEED_BOOKINGS.map((booking) => booking.seedKey)],
  ] as const;
  for (const [collection, field, keys] of expected) {
    const records = await db.collection(collection)
      .find({ [field]: { $in: keys } }, { projection: { [field]: 1 } })
      .toArray();
    const unique = new Set(records.map((record) => record[field]));
    console.log(`[seed] ${collection}: ${unique.size}/${keys.length}`);
    if (records.length !== keys.length || unique.size !== keys.length) {
      throw new Error("Missing or duplicate demo records.");
    }
  }
  console.log("[seed] Demo records verified.");
}

export function reportSeedError(error: unknown): void {
  if (error instanceof SeedConfigurationError) {
    console.error("[seed]", error.message);
    return;
  }
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  console.error("SEED_ERROR", seedStage, Number.isInteger(code) ? code : "unknown");
}

// Only the standalone CLI owns the database connection.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSeed()
    .finally(() => closeDatabase())
    .catch((error: unknown) => {
      reportSeedError(error);
      process.exitCode = 1;
    });
}
