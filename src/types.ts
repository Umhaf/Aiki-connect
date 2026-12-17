export interface Category {
  id: string;
  slug: string;
  nameEn: string;
  nameHa: string;
  descriptionEn: string;
  descriptionHa: string;
  iconName: string;
  imageUrl: string | null;
  displayOrder: number;
  isActive: boolean;
}

export interface Subcategory {
  id: string;
  categoryId: string;
  slug: string;
  nameEn: string;
  nameHa: string;
  requiresLicense: boolean;
  isActive: boolean;
  displayOrder: number;
}

export interface SubscriptionPlan {
  id: string;
  code: string;
  nameEn: string;
  nameHa: string;
  priceMonthlyNgn: number;
  maxPortfolioImages: number;
  maxTeamMembers: number;
  visibilityBoost: string;
  analyticsAccess: boolean;
  featuresJson: string[];
  isActive: boolean;
}

export interface ProviderServiceItem {
  id: string;
  categoryId: string;
  subcategoryId: string;
  categorySlug: string;
  categoryNameEn: string;
  categoryNameHa: string;
  subcategorySlug: string;
  subcategoryNameEn: string;
  subcategoryNameHa: string;
  requiresLicense: boolean;
  basePriceNgn: number;
}

export interface PortfolioItem {
  id: string;
  providerId: string;
  title: string;
  description: string | null;
  imageUrl: string;
  locationLabel: string | null;
  createdAt: string;
}

export interface ProviderReview {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
  customerName: string;
}

export interface ProviderCard {
  id: string;
  userId: string;
  slug: string;
  fullName: string;
  avatarUrl: string | null;
  coverImageUrl?: string | null;
  businessName: string;
  headline: string;
  bio: string;
  yearsExperience: number;
  hourlyRateNgn: number;
  startingPriceNgn: number;
  serviceState: string;
  serviceLga: string;
  serviceCity: string;
  serviceNeighborhood: string;
  serviceRadiusKm: number;
  isAvailable: boolean;
  availabilitySchedule: string;
  verificationLevel: string;
  isLicensedRegulated: boolean;
  licenseNumber: string | null;
  ratingAvg: string;
  reviewCount: number;
  completedJobsCount: number;
  subscriptionTier: string;
  isSampleListing?: boolean;
  services: ProviderServiceItem[];
  skills: string[];
  portfolio: PortfolioItem[];
  reviews?: ProviderReview[];
}

export interface CurrentUser {
  id: string;
  uid: string;
  email: string;
  phone: string | null;
  fullName: string;
  role: string;
  language: string;
  isPhoneVerified: boolean;
  isAdmin: boolean;
}

export interface FirestoreSavedProvider {
  providerId: string;
  providerSlug: string;
  businessName: string;
  serviceLga: string;
}

export interface FirestoreJobDraft {
  id: string;
  title: string;
  categoryId: string;
  state: string;
  lga: string;
  budgetNgn: number;
  description: string;
  status: 'draft' | 'published';
}

export interface FirestoreUserBundle {
  fullName: string;
  role: 'customer' | 'provider';
  language: 'en' | 'ha';
  state: string;
  lga: string;
  bio: string;
  email: string;
  phone: string;
  neighborhood: string;
  savedProviders: FirestoreSavedProvider[];
  jobDrafts: FirestoreJobDraft[];
}

export interface QuoteItem {
  id: string;
  jobRequestId: string;
  providerId: string;
  amountNgn: number;
  estimatedDays: number;
  message: string;
  status: string;
  businessName: string;
  verificationLevel: string;
  ratingAvg: string;
  providerSlug: string;
  createdAt: string;
}

export interface JobRequestItem {
  id: string;
  customerId: string;
  targetProviderId?: string | null;
  isDirectForMe?: boolean;
  categoryId: string;
  subcategoryId: string | null;
  title: string;
  description: string;
  state: string;
  lga: string;
  city: string;
  neighborhood: string;
  budgetNgn: number;
  preferredDate: string | null;
  status: string;
  categoryNameEn: string;
  categoryNameHa: string;
  subcategoryNameEn: string;
  quotes: QuoteItem[];
  images: Array<{ id: string; imageUrl: string }>;
  createdAt: string;
}

export interface BookingItem {
  id: string;
  bookingCode: string;
  jobRequestId: string;
  customerId: string;
  providerId: string;
  agreedAmountNgn: number;
  status: string;
  paymentStatus: string;
  jobTitle: string;
  location: string;
  providerBusinessName: string;
  providerSlug: string;
  customerName: string;
  hasReview: boolean;
  commission: {
    grossAmountNgn: number;
    commissionRatePercent: string;
    commissionAmountNgn: number;
    providerNetAmountNgn: number;
    status: string;
  } | null;
  createdAt: string;
}

export interface ConversationItem {
  id: string;
  subject: string;
  bookingId?: string | null;
  jobRequestId?: string | null;
  counterpartyUserId?: string;
  counterpartyName: string;
  counterpartyRole?: string;
  counterpartyLocation?: string;
  serviceNeeded?: string;
  budgetNgn?: number | null;
  unreadCount?: number;
  lastMessage: string;
  lastMessageAt?: string;
  quotes?: QuoteItem[];
}

export interface NigerianBankOption {
  code: string;
  name: string;
}

export type AppView =
  | 'home'
  | 'browse'
  | 'categories'
  | 'provider-detail'
  | 'post-job'
  | 'pricing'
  | 'how-it-works'
  | 'about'
  | 'contact'
  | 'help'
  | 'privacy'
  | 'terms'
  | 'dashboard';
