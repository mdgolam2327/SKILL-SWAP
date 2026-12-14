import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditLog,
  Booking,
  CreditLedgerEntry,
  Notification,
  OfferTimeSlot,
  Profile,
  Review,
  SkillLevel,
  SkillOffer,
  Wallet,
} from '../utils/types.ts';

interface SeedOfferTemplate {
  mentorId: string;
  title: string;
  description: string;
  category: string;
  level: SkillLevel;
  creditCost: number;
  durationMinutes: 30 | 60;
  availabilityTags: string[];
  slotOffsetsHours: number[];
}

const DEMO_MEMBERS: Array<Omit<Profile, 'created_at'>> = [
  {
    id: 'demo-aria',
    username: 'aria_vance',
    full_name: 'Aria Vance',
    avatar_url: null,
    bio: 'Distributed systems architect & TypeScript mentor in the Arena.',
    xp_points: 240,
    level: 3,
    skills_teaching: ['System Design', 'TypeScript', 'PostgreSQL'],
    skills_learning: ['Web Audio', 'Rust'],
  },
  {
    id: 'demo-kael',
    username: 'kael_mercer',
    full_name: 'Kael Mercer',
    avatar_url: null,
    bio: 'Frontend craftsperson building React 19 & motion-driven UI pods.',
    xp_points: 150,
    level: 2,
    skills_teaching: ['React 19', 'Tailwind v4', 'Framer Motion'],
    skills_learning: ['Kubernetes', 'GraphQL'],
  },
  {
    id: 'demo-lyra',
    username: 'lyra_chen',
    full_name: 'Lyra Chen',
    avatar_url: null,
    bio: 'AI systems engineer specializing in RAG, multi-key gateways & evals.',
    xp_points: 320,
    level: 4,
    skills_teaching: ['AI Agents', 'Python', 'Prompt Engineering'],
    skills_learning: ['Acoustic Guitar', 'UI Design'],
  },
  {
    id: 'demo-orion',
    username: 'orion_solis',
    full_name: 'Orion Solis',
    avatar_url: null,
    bio: 'Cloud reliability engineer turning complex DevOps into clear mental models.',
    xp_points: 60,
    level: 1,
    skills_teaching: ['Docker', 'CI/CD', 'Linux'],
    skills_learning: ['React 19', 'TypeScript'],
  },
  {
    id: 'demo-sera',
    username: 'sera_kova',
    full_name: 'Sera Kova',
    avatar_url: null,
    bio: 'Design systems lead, Web Audio synth builder, and weekend guitarist.',
    xp_points: 180,
    level: 2,
    skills_teaching: ['Figma Systems', 'Web Audio API', 'Acoustic Guitar'],
    skills_learning: ['System Design', 'Python'],
  },
];

const SEED_OFFER_TEMPLATES: SeedOfferTemplate[] = [
  {
    mentorId: 'demo-kael',
    title: 'React 19 Hooks & Concurrent Patterns',
    description:
      'Hands-on walkthrough of useTransition, optimistic state, and render optimization in modern React 19 apps.',
    category: 'Full-Stack',
    level: 'Intermediate',
    creditCost: 3,
    durationMinutes: 60,
    availabilityTags: ['Weekdays', 'Evening'],
    slotOffsetsHours: [0.02, 26, 52, 98],
  },
  {
    mentorId: 'demo-aria',
    title: 'TypeScript Type Gymnastics Workshop',
    description:
      'Master discriminated unions, conditional types, and Zod-to-TS inference for rock-solid API contracts.',
    category: 'Full-Stack',
    level: 'Advanced',
    creditCost: 4,
    durationMinutes: 60,
    availabilityTags: ['Weekend', 'Morning'],
    slotOffsetsHours: [5, 29, 76],
  },
  {
    mentorId: 'demo-aria',
    title: 'PostgreSQL Indexing & RLS Security Lab',
    description:
      'Learn how to write fast Row-Level Security policies and composite indexes without N+1 bottlenecks.',
    category: 'System Design',
    level: 'Intermediate',
    creditCost: 4,
    durationMinutes: 60,
    availabilityTags: ['Weekend', 'Evening'],
    slotOffsetsHours: [18, 42, 90],
  },
  {
    mentorId: 'demo-aria',
    title: 'Rate Limiters & Circuit Breakers from Scratch',
    description:
      'Design resilient multi-provider gateways using round-robin pools, exponential backoff, and circuit states.',
    category: 'System Design',
    level: 'Advanced',
    creditCost: 5,
    durationMinutes: 60,
    availabilityTags: ['Weekdays', 'Night'],
    slotOffsetsHours: [24, 48, 120],
  },
  {
    mentorId: 'demo-lyra',
    title: 'Building Tool-Using AI Agents Safely',
    description:
      'Structured JSON outputs, schema validation, and anti-hallucination guardrails for production AI features.',
    category: 'AI & ML',
    level: 'Intermediate',
    creditCost: 4,
    durationMinutes: 60,
    availabilityTags: ['Weekend', 'Afternoon'],
    slotOffsetsHours: [14, 38, 86],
  },
  {
    mentorId: 'demo-lyra',
    title: 'Prompt Engineering for Multilingual Search',
    description:
      'Translate natural language queries across English and Bengali into deterministic database filter objects.',
    category: 'AI & ML',
    level: 'Beginner',
    creditCost: 2,
    durationMinutes: 30,
    availabilityTags: ['Weekdays', 'Weekend'],
    slotOffsetsHours: [3, 27, 65],
  },
  {
    mentorId: 'demo-orion',
    title: 'Docker Compose & Local Dev Environments',
    description:
      'Containerize Node.js and Postgres services cleanly with zero port conflicts and fast rebuild layers.',
    category: 'DevOps',
    level: 'Beginner',
    creditCost: 2,
    durationMinutes: 30,
    availabilityTags: ['Weekdays', 'Morning'],
    slotOffsetsHours: [20, 44, 92],
  },
  {
    mentorId: 'demo-orion',
    title: 'Zero-Downtime CI/CD Pipelines with GitHub Actions',
    description:
      'Automate typechecks, native Node test suites, and production artifact checks on every pull request.',
    category: 'DevOps',
    level: 'Intermediate',
    creditCost: 3,
    durationMinutes: 60,
    availabilityTags: ['Weekend', 'Morning'],
    slotOffsetsHours: [30, 54, 102],
  },
  {
    mentorId: 'demo-sera',
    title: 'Figma Design Tokens to Tailwind CSS v4',
    description:
      'Bridge visual tokens directly into CSS @theme variables with dark sci-fi contrast and accessibility.',
    category: 'UI/UX',
    level: 'Beginner',
    creditCost: 2,
    durationMinutes: 30,
    availabilityTags: ['Weekdays', 'Afternoon'],
    slotOffsetsHours: [8, 32, 80],
  },
  {
    mentorId: 'demo-kael',
    title: 'Micro-Interactions with Framer Motion',
    description:
      'Craft crisp, GPU-friendly transitions and layout animations without hurting frame budgets.',
    category: 'UI/UX',
    level: 'Intermediate',
    creditCost: 3,
    durationMinutes: 30,
    availabilityTags: ['Weekend', 'Evening'],
    slotOffsetsHours: [12, 36, 84],
  },
  {
    mentorId: 'demo-sera',
    title: 'Procedural Synth & Web Audio API Basics',
    description:
      'Generate clicks, chimes, and ambient pads with Oscillators, GainNodes, and BiquadFilters—zero MP3s.',
    category: 'Audio & 3D',
    level: 'Beginner',
    creditCost: 3,
    durationMinutes: 60,
    availabilityTags: ['Weekend', 'Night'],
    slotOffsetsHours: [16, 40, 110],
  },
  {
    mentorId: 'demo-kael',
    title: 'HTML5 Canvas Perspective Grids & Particles',
    description:
      'Build lightweight 60fps requestAnimationFrame backdrops with crisp DPR scaling and minimal GC churn.',
    category: 'Audio & 3D',
    level: 'Intermediate',
    creditCost: 3,
    durationMinutes: 30,
    availabilityTags: ['Weekdays', 'Evening'],
    slotOffsetsHours: [22, 46, 94],
  },
  {
    mentorId: 'demo-sera',
    title: 'Weekend Acoustic Guitar Chord Transitions',
    description:
      'Build clean barre-chord transitions, strumming dynamics, and rhythm timing for beginners.',
    category: 'Music & Creative',
    level: 'Beginner',
    creditCost: 1,
    durationMinutes: 30,
    availabilityTags: ['Weekend', 'Morning'],
    slotOffsetsHours: [6, 50, 116],
  },
  {
    mentorId: 'demo-lyra',
    title: 'Python Fast-Track for Data & Automation',
    description:
      'Write clean typed Python scripts for APIs, data parsing, and automated verification workflows.',
    category: 'Full-Stack',
    level: 'Beginner',
    creditCost: 2,
    durationMinutes: 30,
    availabilityTags: ['Weekdays', 'Morning'],
    slotOffsetsHours: [10, 34, 72],
  },
];

export const STARTING_DEMO_CREDITS = 10;

const SNAPSHOT_PATH = path.resolve(process.cwd(), '.demo-state.json');

interface DemoSnapshot {
  profiles: Array<[string, Profile]>;
  wallets: Array<[string, Wallet]>;
  ledger: CreditLedgerEntry[];
  offers: Array<[string, SkillOffer]>;
  slots: Array<[string, OfferTimeSlot]>;
  bookings: Array<[string, Booking]>;
  reviews: Array<[string, Review]>;
  notifications: Notification[];
  auditLogs: AuditLog[];
}

class DemoStore {
  public profiles = new Map<string, Profile>();
  public wallets = new Map<string, Wallet>();
  public ledger: CreditLedgerEntry[] = [];
  public offers = new Map<string, SkillOffer>();
  public slots = new Map<string, OfferTimeSlot>();
  public bookings = new Map<string, Booking>();
  public reviews = new Map<string, Review>();
  public notifications: Notification[] = [];
  public auditLogs: AuditLog[] = [];

  constructor() {
    if (!this.loadSnapshot()) {
      this.reset();
    }
  }

  public persist(): void {
    if (process.env.NODE_ENV === 'test') return;
    try {
      const payload: DemoSnapshot = {
        profiles: Array.from(this.profiles.entries()),
        wallets: Array.from(this.wallets.entries()),
        ledger: this.ledger,
        offers: Array.from(this.offers.entries()),
        slots: Array.from(this.slots.entries()),
        bookings: Array.from(this.bookings.entries()),
        reviews: Array.from(this.reviews.entries()),
        notifications: this.notifications,
        auditLogs: this.auditLogs,
      };
      fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(payload), 'utf8');
    } catch {
      // Ignore snapshot write failures on read-only filesystems
    }
  }

  private loadSnapshot(): boolean {
    if (process.env.NODE_ENV === 'test') return false;
    try {
      if (!fs.existsSync(SNAPSHOT_PATH)) return false;
      const raw = fs.readFileSync(SNAPSHOT_PATH, 'utf8');
      const parsed = JSON.parse(raw) as DemoSnapshot;
      if (!Array.isArray(parsed.profiles) || !Array.isArray(parsed.offers)) {
        return false;
      }
      this.profiles = new Map(parsed.profiles);
      this.wallets = new Map(parsed.wallets);
      this.ledger = parsed.ledger ?? [];
      this.offers = new Map(parsed.offers);
      this.slots = new Map(parsed.slots);
      this.bookings = new Map(parsed.bookings);
      this.reviews = new Map(parsed.reviews);
      this.notifications = parsed.notifications ?? [];
      this.auditLogs = parsed.auditLogs ?? [];
      return true;
    } catch {
      return false;
    }
  }

  public reset(): void {
    this.profiles.clear();
    this.wallets.clear();
    this.ledger = [];
    this.offers.clear();
    this.slots.clear();
    this.bookings.clear();
    this.reviews.clear();
    this.notifications = [];
    this.auditLogs = [];

    const now = Date.now();
    const nowIso = new Date(now).toISOString();

    for (const member of DEMO_MEMBERS) {
      this.profiles.set(member.id, {
        ...member,
        skills_teaching: [...member.skills_teaching],
        skills_learning: [...member.skills_learning],
        created_at: nowIso,
      });

      this.wallets.set(member.id, {
        user_id: member.id,
        available_credits: STARTING_DEMO_CREDITS,
        escrow_credits: 0,
        updated_at: nowIso,
      });

      this.ledger.push({
        id: `led-init-${member.id}`,
        user_id: member.id,
        amount: STARTING_DEMO_CREDITS,
        transaction_type: 'SIGNUP_BONUS',
        reference_id: null,
        description: 'Initial Arena Demo Credits',
        created_at: nowIso,
      });
    }

    SEED_OFFER_TEMPLATES.forEach((tpl, idx) => {
      const offerId = `offer-${String(idx + 1).padStart(2, '0')}`;
      const mentor = this.profiles.get(tpl.mentorId);

      const offerSlots: OfferTimeSlot[] = tpl.slotOffsetsHours.map(
        (offsetHrs, slotIdx) => {
          const startMs = now + offsetHrs * 60 * 60 * 1000;
          const endMs = startMs + tpl.durationMinutes * 60 * 1000;
          const slot: OfferTimeSlot = {
            id: `${offerId}-slot-${slotIdx + 1}`,
            offer_id: offerId,
            start_time: new Date(startMs).toISOString(),
            end_time: new Date(endMs).toISOString(),
            is_booked: false,
          };
          this.slots.set(slot.id, slot);
          return slot;
        }
      );

      this.offers.set(offerId, {
        id: offerId,
        mentor_id: tpl.mentorId,
        mentor_name: mentor?.full_name ?? mentor?.username ?? 'Mentor',
        mentor_username: mentor?.username ?? 'mentor',
        title: tpl.title,
        description: tpl.description,
        category: tpl.category,
        level: tpl.level,
        credit_cost: tpl.creditCost,
        duration_minutes: tpl.durationMinutes,
        availability_tags: [...tpl.availabilityTags],
        average_rating: 0,
        rating_count: 0,
        is_active: true,
        time_slots: offerSlots,
        created_at: new Date(now - (idx + 1) * 60_000).toISOString(),
      });
    });

    this.persist();
  }

  public getOfferWithSlots(offerId: string): SkillOffer | null {
    const offer = this.offers.get(offerId);
    if (!offer) return null;
    const mentor = this.profiles.get(offer.mentor_id);
    const offerSlots = Array.from(this.slots.values())
      .filter((s) => s.offer_id === offerId)
      .sort(
        (a, b) =>
          new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      );

    return {
      ...offer,
      mentor_name: mentor?.full_name ?? mentor?.username ?? offer.mentor_name,
      mentor_username: mentor?.username ?? offer.mentor_username,
      time_slots: offerSlots,
    };
  }

  public listOffersWithSlots(): SkillOffer[] {
    return Array.from(this.offers.keys())
      .map((id) => this.getOfferWithSlots(id))
      .filter((o): o is SkillOffer => o !== null);
  }

  public nextId(prefix: string): string {
    return `${prefix}-${randomUUID().slice(0, 8)}`;
  }
}

export const demoStore = new DemoStore();
