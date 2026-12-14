export type TransactionType =
  | 'SIGNUP_BONUS'
  | 'BOOKING_ESCROW'
  | 'SESSION_EARNED'
  | 'REFUND'
  | 'PENALTY';

export type BookingStatus = 'Booked' | 'Completed' | 'Cancelled';

export type SkillLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export interface Profile {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  xp_points: number;
  level: number;
  skills_teaching: string[];
  skills_learning: string[];
  created_at: string;
}

export interface Wallet {
  user_id: string;
  available_credits: number;
  escrow_credits: number;
  updated_at: string;
}

export interface CreditLedgerEntry {
  id: string;
  user_id: string;
  amount: number;
  transaction_type: TransactionType;
  reference_id: string | null;
  description: string | null;
  created_at: string;
}

export interface OfferTimeSlot {
  id: string;
  offer_id: string;
  start_time: string;
  end_time: string;
  is_booked: boolean;
}

export interface SkillOffer {
  id: string;
  mentor_id: string;
  mentor_name?: string;
  mentor_username?: string;
  title: string;
  description: string;
  category: string;
  level: SkillLevel;
  credit_cost: number;
  duration_minutes: 30 | 60;
  availability_tags: string[];
  average_rating: number;
  rating_count: number;
  is_active: boolean;
  time_slots?: OfferTimeSlot[];
  created_at: string;
}

export interface Booking {
  id: string;
  offer_id: string;
  offer_title?: string;
  slot_id: string;
  learner_id: string;
  mentor_id: string;
  scheduled_at: string;
  end_at: string;
  status: BookingStatus;
  credits_locked: number;
  meeting_link: string | null;
  has_review?: boolean;
  created_at: string;
}

export interface Review {
  id: string;
  booking_id: string;
  offer_id: string;
  reviewer_id: string;
  reviewee_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}
