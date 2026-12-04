import bcrypt from "bcryptjs";
import { prisma } from "./index.js";
import { DEFAULT_TIMER_CUSTOMIZATION } from "@timeflow/shared";

const base = DEFAULT_TIMER_CUSTOMIZATION;

const SYSTEM_TEMPLATES = [
  // MINIMAL (6 — includes clean no-upper-text numbers & clocks)
  {
    name: "Pure Black",
    description: "Zero-distraction pure obsidian canvas with bold white numerals and no upper text.",
    category: "MINIMAL" as const,
    style: "MINIMAL" as const,
    customization: {
      ...base,
      fontSize: 210,
      backgroundType: "SOLID",
      backgroundColor: "#000000",
      textColor: "#FFFFFF",
      accentColor: "#71717A",
      glowIntensity: 0,
      shadowIntensity: 0,
      showCircularProgress: false,
      showLabel: false,
      label: "",
    },
  },
  {
    name: "Pure White",
    description: "High-key studio white backdrop with razor-sharp obsidian typography and no upper text.",
    category: "MINIMAL" as const,
    style: "MINIMAL" as const,
    customization: {
      ...base,
      fontSize: 210,
      backgroundType: "SOLID",
      backgroundColor: "#F8FAFC",
      textColor: "#09090B",
      accentColor: "#334155",
      glowIntensity: 0,
      shadowIntensity: 0,
      showCircularProgress: false,
      showLabel: false,
      label: "",
    },
  },
  {
    name: "Clean Typography",
    description: "Editorial oversized numerals with minimalist hairline accent and no upper text.",
    category: "MINIMAL" as const,
    style: "MINIMALIST_TYPOGRAPHY" as const,
    customization: {
      ...base,
      fontFamily: "Inter",
      fontSize: 220,
      fontWeight: "800",
      backgroundType: "SOLID",
      backgroundColor: "#0A0A0C",
      textColor: "#F4F4F5",
      accentColor: "#6366F1",
      glowIntensity: 0,
      shadowIntensity: 10,
      showCircularProgress: false,
      showLabel: false,
      label: "",
    },
  },
  {
    name: "Minimal Digital Clock",
    description: "Large tabular monospace digital readout with no upper label.",
    category: "MINIMAL" as const,
    style: "DIGITAL" as const,
    customization: {
      ...base,
      fontSize: 205,
      backgroundType: "GRADIENT",
      gradientFrom: "#090A0F",
      gradientTo: "#11131C",
      textColor: "#E2E8F0",
      accentColor: "#94A3B8",
      glowIntensity: 6,
      showCircularProgress: false,
      showLabel: false,
      label: "",
    },
  },
  {
    name: "Pure Circular (No Label)",
    description: "Clean radial countdown ring with centered bold digits and no upper text.",
    category: "MINIMAL" as const,
    style: "CIRCULAR" as const,
    customization: {
      ...base,
      fontSize: 190,
      backgroundType: "SOLID",
      backgroundColor: "#05060A",
      textColor: "#FFFFFF",
      accentColor: "#6366F1",
      glowIntensity: 18,
      showCircularProgress: true,
      showLabel: false,
      label: "",
    },
  },
  {
    name: "Pure Flip Clock (No Label)",
    description: "Crisp split-flap mechanical clock cards without any upper header text.",
    category: "MINIMAL" as const,
    style: "FLIP_CLOCK" as const,
    customization: {
      ...base,
      fontSize: 190,
      backgroundType: "SOLID",
      backgroundColor: "#06070B",
      textColor: "#FFFFFF",
      accentColor: "#3B82F6",
      glowIntensity: 0,
      showCircularProgress: false,
      showLabel: false,
      label: "",
    },
  },

  // PREMIUM (4)
  {
    name: "Luxury Gold",
    description: "Executive dark charcoal surface with warm champagne gold ring.",
    category: "PREMIUM" as const,
    style: "CIRCULAR" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#0B0A08",
      gradientTo: "#1F180B",
      textColor: "#FEF3C7",
      accentColor: "#F59E0B",
      glowIntensity: 30,
      showCircularProgress: true,
      label: "EXECUTIVE SESSION",
    },
  },
  {
    name: "Glassmorphism",
    description: "Deep indigo frosted glass aesthetic with luminous violet trim.",
    category: "PREMIUM" as const,
    style: "FLIP_CLOCK" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#0B1026",
      gradientTo: "#1E1B4B",
      textColor: "#F8FAFC",
      accentColor: "#818CF8",
      glowIntensity: 24,
      showCircularProgress: false,
      label: "STUDIO GLASS",
    },
  },
  {
    name: "Elegant Gradients",
    description: "Silky midnight-plum gradient paired with smooth progress indicator.",
    category: "PREMIUM" as const,
    style: "PROGRESS_BAR" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#0F0A1A",
      gradientTo: "#27133B",
      gradientAngle: 145,
      textColor: "#FAF5FF",
      accentColor: "#C084FC",
      glowIntensity: 28,
      showProgressBar: true,
      showCircularProgress: false,
      label: "PREMIUM SESSION",
    },
  },
  {
    name: "Premium Typography",
    description: "Refined editorial spacing on obsidian sapphire backdrop.",
    category: "PREMIUM" as const,
    style: "MINIMALIST_TYPOGRAPHY" as const,
    customization: {
      ...base,
      fontFamily: "Space Grotesk",
      fontWeight: "700",
      backgroundType: "GRADIENT",
      gradientFrom: "#070B14",
      gradientTo: "#101B33",
      textColor: "#F1F5F9",
      accentColor: "#38BDF8",
      glowIntensity: 18,
      showCircularProgress: false,
      label: "MASTERCLASS",
    },
  },

  // FUTURISTIC (4)
  {
    name: "Neon Blue",
    description: "Electric cyan glow engineered for tech streams and broadcasts.",
    category: "FUTURISTIC" as const,
    style: "NEON" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#040814",
      gradientTo: "#0B1836",
      textColor: "#E0F2FE",
      accentColor: "#0EA5E9",
      glowIntensity: 70,
      showCircularProgress: false,
      label: "NEON SEQUENCE",
    },
  },
  {
    name: "Cyberpunk",
    description: "High-voltage magenta and midnight grid countdown aesthetic.",
    category: "FUTURISTIC" as const,
    style: "NEON" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#0D0517",
      gradientTo: "#240A38",
      textColor: "#FDF4FF",
      accentColor: "#E879F9",
      glowIntensity: 75,
      animationStyle: "PULSE",
      showCircularProgress: false,
      label: "CYBERNETIC LINK",
    },
  },
  {
    name: "Digital Matrix",
    description: "Phosphor emerald terminal digits on deep black canvas.",
    category: "FUTURISTIC" as const,
    style: "DIGITAL" as const,
    customization: {
      ...base,
      backgroundType: "SOLID",
      backgroundColor: "#030A06",
      textColor: "#6EE7B7",
      accentColor: "#10B981",
      glowIntensity: 48,
      showProgressBar: true,
      showCircularProgress: false,
      label: "MATRIX SYNC",
    },
  },
  {
    name: "Sci-Fi Interface",
    description: "Telemetry HUD corner brackets with precision orbital arc.",
    category: "FUTURISTIC" as const,
    style: "FUTURISTIC" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#04070E",
      gradientTo: "#0D172A",
      textColor: "#E2E8F0",
      accentColor: "#818CF8",
      glowIntensity: 38,
      showCircularProgress: true,
      label: "ORBITAL TELEMETRY",
    },
  },

  // CINEMATIC (4)
  {
    name: "Dramatic Red",
    description: "Widescreen letterbox broadcast framing with crimson tension.",
    category: "CINEMATIC" as const,
    style: "CINEMATIC" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#0A0305",
      gradientTo: "#2B0810",
      textColor: "#FFFFFF",
      accentColor: "#EF4444",
      glowIntensity: 42,
      endingAnimation: "PULSE",
      showCircularProgress: false,
      label: "PREMIERE STARTS IN",
    },
  },
  {
    name: "Space Countdown",
    description: "Deep cosmos indigo radial ring with stellar glow.",
    category: "CINEMATIC" as const,
    style: "CIRCULAR" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#03050D",
      gradientTo: "#0D1330",
      textColor: "#F8FAFC",
      accentColor: "#60A5FA",
      glowIntensity: 45,
      showCircularProgress: true,
      label: "MISSION T-MINUS",
    },
  },
  {
    name: "Rocket Launch",
    description: "Mission control HUD countdown with dramatic amber ignition accent.",
    category: "CINEMATIC" as const,
    style: "FUTURISTIC" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#0B0705",
      gradientTo: "#291408",
      textColor: "#FFF7ED",
      accentColor: "#F97316",
      glowIntensity: 50,
      endingAnimation: "FLASH",
      showCircularProgress: false,
      label: "IGNITION SEQUENCE",
    },
  },
  {
    name: "Explosive Visual Effects",
    description: "High-intensity final flash countdown for stream reveals.",
    category: "CINEMATIC" as const,
    style: "CINEMATIC" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#09040B",
      gradientTo: "#2D0B1F",
      textColor: "#FFFFFF",
      accentColor: "#F43F5E",
      glowIntensity: 62,
      animationStyle: "PULSE",
      endingAnimation: "FLASH",
      showCircularProgress: false,
      label: "LIVE REVEAL",
    },
  },

  // STUDY (4)
  {
    name: "Pomodoro",
    description: "Classic 25-minute calm indigo circular focus timer.",
    category: "STUDY" as const,
    style: "CIRCULAR" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#080B14",
      gradientTo: "#141A33",
      textColor: "#F8FAFC",
      accentColor: "#6366F1",
      glowIntensity: 20,
      showCircularProgress: true,
      label: "POMODORO SESSION",
    },
  },
  {
    name: "Deep Work",
    description: "Low-glare charcoal canvas for distraction-free coding & reading.",
    category: "STUDY" as const,
    style: "DIGITAL" as const,
    customization: {
      ...base,
      backgroundType: "SOLID",
      backgroundColor: "#0B0E14",
      textColor: "#E2E8F0",
      accentColor: "#3B82F6",
      glowIntensity: 12,
      showProgressBar: true,
      showCircularProgress: false,
      label: "DEEP WORK",
    },
  },
  {
    name: "Study Break",
    description: "Soft mint-slate restorative break countdown.",
    category: "STUDY" as const,
    style: "PROGRESS_BAR" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#07100E",
      gradientTo: "#0F2622",
      textColor: "#ECFDF5",
      accentColor: "#34D399",
      glowIntensity: 16,
      showProgressBar: true,
      showCircularProgress: false,
      label: "RECHARGE BREAK",
    },
  },
  {
    name: "Exam Countdown",
    description: "High-clarity analog + digital clock for timed practice tests.",
    category: "STUDY" as const,
    style: "ANALOG" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#090B10",
      gradientTo: "#171C28",
      textColor: "#F8FAFC",
      accentColor: "#60A5FA",
      glowIntensity: 10,
      showCircularProgress: false,
      label: "TIMED EXAM",
    },
  },

  // FITNESS (4)
  {
    name: "HIIT",
    description: "High-contrast emerald progress bar built for intense intervals.",
    category: "FITNESS" as const,
    style: "PROGRESS_BAR" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#050D0A",
      gradientTo: "#0D241B",
      textColor: "#ECFDF5",
      accentColor: "#10B981",
      glowIntensity: 32,
      animationStyle: "PULSE",
      showProgressBar: true,
      showCircularProgress: false,
      label: "HIIT WORK",
    },
  },
  {
    name: "Tabata",
    description: "Bold energetic orange digital interval display.",
    category: "FITNESS" as const,
    style: "DIGITAL" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#100805",
      gradientTo: "#291208",
      textColor: "#FFF7ED",
      accentColor: "#FB923C",
      glowIntensity: 36,
      showProgressBar: true,
      showCircularProgress: false,
      label: "TABATA ROUND",
    },
  },
  {
    name: "Workout Intervals",
    description: "Dynamic circular arc timer for circuit training.",
    category: "FITNESS" as const,
    style: "CIRCULAR" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#070C14",
      gradientTo: "#0E1F33",
      textColor: "#F0F9FF",
      accentColor: "#06B6D4",
      glowIntensity: 30,
      showCircularProgress: true,
      label: "ACTIVE SET",
    },
  },
  {
    name: "Rest Countdown",
    description: "Cool recovery slate countdown between sets.",
    category: "FITNESS" as const,
    style: "MINIMAL" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#090D12",
      gradientTo: "#131C26",
      textColor: "#E0F2FE",
      accentColor: "#38BDF8",
      glowIntensity: 14,
      showProgressBar: true,
      showCircularProgress: false,
      label: "REST & RECOVER",
    },
  },

  // EVENTS (4)
  {
    name: "Birthday",
    description: "Vibrant rose-violet celebration countdown.",
    category: "EVENTS" as const,
    style: "FLIP_CLOCK" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#140718",
      gradientTo: "#2E0E36",
      textColor: "#FDF4FF",
      accentColor: "#EC4899",
      glowIntensity: 32,
      animationStyle: "BOUNCE",
      showCircularProgress: false,
      label: "BIRTHDAY CELEBRATION",
    },
  },
  {
    name: "New Year",
    description: "Midnight gala violet-gold flip clock for countdown broadcasts.",
    category: "EVENTS" as const,
    style: "FLIP_CLOCK" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#090614",
      gradientTo: "#1E1238",
      textColor: "#FEFCE8",
      accentColor: "#FACC15",
      glowIntensity: 36,
      endingAnimation: "FLASH",
      showCircularProgress: false,
      label: "NEW YEAR COUNTDOWN",
    },
  },
  {
    name: "Christmas",
    description: "Festive deep-pine and warm crimson holiday countdown.",
    category: "EVENTS" as const,
    style: "CIRCULAR" as const,
    customization: {
      ...base,
      backgroundType: "GRADIENT",
      gradientFrom: "#06120B",
      gradientTo: "#1A0A0D",
      textColor: "#FEF2F2",
      accentColor: "#EF4444",
      glowIntensity: 28,
      showCircularProgress: true,
      label: "HOLIDAY COUNTDOWN",
    },
  },
  {
    name: "Wedding Countdown",
    description: "Warm ivory-gold romantic typography countdown.",
    category: "EVENTS" as const,
    style: "MINIMALIST_TYPOGRAPHY" as const,
    customization: {
      ...base,
      fontFamily: "Space Grotesk",
      backgroundType: "GRADIENT",
      gradientFrom: "#120E0B",
      gradientTo: "#261E16",
      textColor: "#FFFBEB",
      accentColor: "#FBBF24",
      glowIntensity: 18,
      showCircularProgress: false,
      label: "FOREVER BEGINS IN",
    },
  },
];

async function seed() {
  console.log("[TimeFlow Seed] Seeding database...");

  // 1. Upsert all 28 system templates across 7 categories
  for (const tpl of SYSTEM_TEMPLATES) {
    const existing = await prisma.timerTemplate.findFirst({
      where: { name: tpl.name, isSystem: true },
    });
    if (existing) {
      await prisma.timerTemplate.update({
        where: { id: existing.id },
        data: {
          description: tpl.description,
          category: tpl.category,
          style: tpl.style,
          customization: tpl.customization,
        },
      });
    } else {
      await prisma.timerTemplate.create({
        data: {
          name: tpl.name,
          description: tpl.description,
          category: tpl.category,
          style: tpl.style,
          customization: tpl.customization,
          isSystem: true,
        },
      });
    }
  }

  // 2. Seed demo studio user
  const demoEmail = "studio@timeflow.local";
  let user = await prisma.user.findUnique({ where: { email: demoEmail } });
  if (!user) {
    const passwordHash = await bcrypt.hash("TimeFlow2026!", 10);
    user = await prisma.user.create({
      data: {
        email: demoEmail,
        name: "Studio Producer",
        passwordHash,
        role: "ADMIN",
      },
    });
  }

  // 3. Seed default application settings
  await prisma.applicationSettings.upsert({
    where: { userId: user.id },
    update: {},
    create: {
      userId: user.id,
      defaultResolution: "1080p",
      defaultFps: 30,
      defaultBitrateKbps: 8000,
      defaultStyle: "DIGITAL",
      defaultAudioMode: "NONE",
      defaultVisibility: "PRIVATE",
      publishingTimezone: "UTC",
      storagePath: "./storage",
      renderConcurrency: 2,
    },
  });

  // 4. Seed starter timer configurations if none exist for demo user
  const configCount = await prisma.timerConfiguration.count({
    where: { userId: user.id },
  });

  if (configCount === 0) {
    const firstTemplate = await prisma.timerTemplate.findFirst({
      where: { isSystem: true, name: "Pomodoro" },
    });

    await prisma.timerConfiguration.createMany({
      data: [
        {
          userId: user.id,
          templateId: firstTemplate?.id ?? null,
          name: "25m Deep Work Focus",
          description: "Standard Pomodoro focus block in Full HD",
          durationSeconds: 1500,
          style: "CIRCULAR",
          resolution: "1080p",
          aspectRatio: "16:9",
          fps: 30,
          customization: {
            ...DEFAULT_TIMER_CUSTOMIZATION,
            label: "DEEP WORK",
            accentColor: "#6366F1",
          },
          audioSettings: {
            mode: "NONE",
            volume: 0.7,
            fadeInSeconds: 1,
            fadeOutSeconds: 2,
            bellAtEnd: true,
          },
        },
        {
          userId: user.id,
          templateId: firstTemplate?.id ?? null,
          name: "10m Neon Countdown",
          description: "High-energy cyber glow countdown",
          durationSeconds: 600,
          style: "NEON",
          resolution: "1080p",
          aspectRatio: "16:9",
          fps: 60,
          customization: {
            ...DEFAULT_TIMER_CUSTOMIZATION,
            label: "STARTING SOON",
            accentColor: "#38BDF8",
            glowIntensity: 65,
            showCircularProgress: false,
          },
          audioSettings: {
            mode: "BELL_ON_END",
            volume: 0.8,
            fadeInSeconds: 1,
            fadeOutSeconds: 2,
            bellAtEnd: true,
          },
        },
        {
          userId: user.id,
          templateId: firstTemplate?.id ?? null,
          name: "24h Ultra Marathon Clock",
          description: "Full 24-hour minimal digital countdown",
          durationSeconds: 86400,
          style: "DIGITAL",
          resolution: "1080p",
          aspectRatio: "16:9",
          fps: 30,
          customization: {
            ...DEFAULT_TIMER_CUSTOMIZATION,
            label: "24 HOUR TIMER",
            backgroundType: "SOLID",
            backgroundColor: "#06070A",
            showCircularProgress: false,
          },
          audioSettings: {
            mode: "NONE",
            volume: 0.5,
            fadeInSeconds: 0,
            fadeOutSeconds: 0,
            bellAtEnd: false,
          },
        },
      ],
    });
  }

  console.log(
    `[TimeFlow Seed] Complete! Seeded ${SYSTEM_TEMPLATES.length} system templates.`
  );
}

seed()
  .catch((err) => {
    console.error("[TimeFlow Seed] Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
