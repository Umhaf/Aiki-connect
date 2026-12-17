import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// 1. users
export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    uid: text('uid').notNull().unique(), // Firebase Auth UID or local:<uuid>
    email: text('email').notNull(),
    phone: text('phone'),
    passwordHash: text('password_hash'),
    fullName: text('full_name').notNull(),
    role: text('role').notNull().default('customer'), // customer | provider | admin
    language: text('language').notNull().default('en'), // en | ha
    avatarUrl: text('avatar_url'),
    isPhoneVerified: boolean('is_phone_verified').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_users_email').on(table.email),
    index('idx_users_role').on(table.role),
  ],
);

// 2. customer_profiles
export const customerProfiles = pgTable('customer_profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  preferredState: text('preferred_state').notNull().default('Kano'),
  preferredLga: text('preferred_lga').notNull().default('Nassarawa'),
  bio: text('bio'),
  totalBookings: integer('total_bookings').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 3. provider_profiles
export const providerProfiles = pgTable(
  'provider_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    slug: text('slug').notNull().unique(),
    businessName: text('business_name').notNull(),
    headline: text('headline').notNull(),
    bio: text('bio').notNull(),
    coverImageUrl: text('cover_image_url'),
    yearsExperience: integer('years_experience').notNull().default(1),
    hourlyRateNgn: integer('hourly_rate_ngn').notNull().default(5000),
    startingPriceNgn: integer('starting_price_ngn').notNull().default(15000),
    serviceState: text('service_state').notNull().default('Kano'),
    serviceLga: text('service_lga').notNull().default('Kano Municipal'),
    serviceCity: text('service_city').notNull().default('Kano'),
    serviceNeighborhood: text('service_neighborhood').notNull().default('Sabon Gari'),
    serviceRadiusKm: integer('service_radius_km').notNull().default(25),
    isAvailable: boolean('is_available').notNull().default(true),
    availabilitySchedule: text('availability_schedule').notNull().default('Mon–Sat, 8:00 AM – 6:00 PM'),
    verificationLevel: text('verification_level').notNull().default('unverified'), // unverified | phone_verified | identity_verified | credentials_verified | business_verified
    isLicensedRegulated: boolean('is_licensed_regulated').notNull().default(false),
    licenseNumber: text('license_number'),
    ratingAvg: numeric('rating_avg', { precision: 3, scale: 2 }).notNull().default('0.00'),
    reviewCount: integer('review_count').notNull().default(0),
    completedJobsCount: integer('completed_jobs_count').notNull().default(0),
    subscriptionTier: text('subscription_tier').notNull().default('free'), // free | pro | business
    payoutBankCode: text('payout_bank_code'),
    payoutBankName: text('payout_bank_name'),
    payoutAccountNumber: text('payout_account_number'),
    payoutAccountName: text('payout_account_name'),
    paystackSubaccountCode: text('paystack_subaccount_code'),
    paystackRecipientCode: text('paystack_recipient_code'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_provider_state_lga').on(table.serviceState, table.serviceLga),
    index('idx_provider_verification').on(table.verificationLevel),
    index('idx_provider_rating').on(table.ratingAvg),
  ],
);

// 4. addresses (privateStreetLine is never exposed publicly)
export const addresses = pgTable(
  'addresses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    label: text('label').notNull().default('Primary'),
    state: text('state').notNull().default('Kano'),
    lga: text('lga').notNull(),
    city: text('city').notNull().default('Kano'),
    neighborhood: text('neighborhood').notNull(),
    publicAreaLabel: text('public_area_label').notNull(),
    privateStreetLine: text('private_street_line'),
    latitude: numeric('latitude', { precision: 10, scale: 6 }),
    longitude: numeric('longitude', { precision: 10, scale: 6 }),
    isDefault: boolean('is_default').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_addresses_user').on(table.userId)],
);

// 5. categories
export const categories = pgTable('categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: text('slug').notNull().unique(),
  nameEn: text('name_en').notNull(),
  nameHa: text('name_ha').notNull(),
  descriptionEn: text('description_en').notNull(),
  descriptionHa: text('description_ha').notNull(),
  iconName: text('icon_name').notNull(),
  imageUrl: text('image_url'),
  displayOrder: integer('display_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 6. subcategories
export const subcategories = pgTable(
  'subcategories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    categoryId: uuid('category_id')
      .references(() => categories.id, { onDelete: 'cascade' })
      .notNull(),
    slug: text('slug').notNull().unique(),
    nameEn: text('name_en').notNull(),
    nameHa: text('name_ha').notNull(),
    requiresLicense: boolean('requires_license').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    displayOrder: integer('display_order').notNull().default(0),
  },
  (table) => [index('idx_subcategories_cat').on(table.categoryId)],
);

// 7. provider_services
export const providerServices = pgTable(
  'provider_services',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerId: uuid('provider_id')
      .references(() => providerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: uuid('category_id')
      .references(() => categories.id, { onDelete: 'cascade' })
      .notNull(),
    subcategoryId: uuid('subcategory_id')
      .references(() => subcategories.id, { onDelete: 'cascade' })
      .notNull(),
    basePriceNgn: integer('base_price_ngn').notNull().default(15000),
    description: text('description'),
  },
  (table) => [
    uniqueIndex('uq_provider_subcategory').on(table.providerId, table.subcategoryId),
    index('idx_provider_services_cat').on(table.categoryId),
  ],
);

// 8. provider_portfolio
export const providerPortfolio = pgTable(
  'provider_portfolio',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerId: uuid('provider_id')
      .references(() => providerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    description: text('description'),
    imageUrl: text('image_url').notNull(),
    locationLabel: text('location_label'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_portfolio_provider').on(table.providerId)],
);

// 9. provider_skills
export const providerSkills = pgTable(
  'provider_skills',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerId: uuid('provider_id')
      .references(() => providerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    skillName: text('skill_name').notNull(),
  },
  (table) => [index('idx_skills_provider').on(table.providerId)],
);

// 10. verifications
export const verifications = pgTable(
  'verifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerId: uuid('provider_id')
      .references(() => providerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    requestedLevel: text('requested_level').notNull(), // phone_verified | identity_verified | credentials_verified | business_verified
    documentType: text('document_type').notNull(), // NIN | CAC | COREN | ARCON | TradeTest
    documentRef: text('document_ref').notNull(),
    status: text('status').notNull().default('pending'), // pending | approved | rejected
    reviewerUserId: uuid('reviewer_user_id').references(() => users.id),
    reviewerNotes: text('reviewer_notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    reviewedAt: timestamp('reviewed_at'),
  },
  (table) => [index('idx_verifications_provider').on(table.providerId)],
);

// 11. job_requests
export const jobRequests = pgTable(
  'job_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    targetProviderId: uuid('target_provider_id').references(() => providerProfiles.id, {
      onDelete: 'set null',
    }),
    categoryId: uuid('category_id')
      .references(() => categories.id)
      .notNull(),
    subcategoryId: uuid('subcategory_id').references(() => subcategories.id),
    title: text('title').notNull(),
    description: text('description').notNull(),
    state: text('state').notNull().default('Kano'),
    lga: text('lga').notNull().default('Nassarawa'),
    city: text('city').notNull().default('Kano'),
    neighborhood: text('neighborhood').notNull().default('Bompai'),
    budgetNgn: integer('budget_ngn').notNull(),
    preferredDate: text('preferred_date'),
    status: text('status').notNull().default('Open'), // Open | Quoted | Accepted | Confirmed | In Progress | Completed | Cancelled | Disputed
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_jobs_customer').on(table.customerId),
    index('idx_jobs_category').on(table.categoryId),
    index('idx_jobs_status').on(table.status),
  ],
);

// 12. job_request_images
export const jobRequestImages = pgTable('job_request_images', {
  id: uuid('id').defaultRandom().primaryKey(),
  jobRequestId: uuid('job_request_id')
    .references(() => jobRequests.id, { onDelete: 'cascade' })
    .notNull(),
  imageUrl: text('image_url').notNull(),
  caption: text('caption'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. quotes
export const quotes = pgTable(
  'quotes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    jobRequestId: uuid('job_request_id')
      .references(() => jobRequests.id, { onDelete: 'cascade' })
      .notNull(),
    providerId: uuid('provider_id')
      .references(() => providerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    amountNgn: integer('amount_ngn').notNull(),
    estimatedDays: integer('estimated_days').notNull().default(2),
    message: text('message').notNull(),
    status: text('status').notNull().default('pending'), // pending | accepted | rejected | withdrawn
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_quotes_job').on(table.jobRequestId),
    index('idx_quotes_provider').on(table.providerId),
  ],
);

// 14. bookings
export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingCode: text('booking_code').notNull().unique(),
    jobRequestId: uuid('job_request_id')
      .references(() => jobRequests.id, { onDelete: 'cascade' })
      .notNull(),
    quoteId: uuid('quote_id')
      .references(() => quotes.id)
      .notNull(),
    customerId: uuid('customer_id')
      .references(() => users.id)
      .notNull(),
    providerId: uuid('provider_id')
      .references(() => providerProfiles.id)
      .notNull(),
    agreedAmountNgn: integer('agreed_amount_ngn').notNull(),
    status: text('status').notNull().default('Accepted'), // Open | Quoted | Accepted | Confirmed | In Progress | Completed | Cancelled | Disputed
    paymentStatus: text('payment_status').notNull().default('unpaid'), // unpaid | paid | refunded
    customerConfirmedAt: timestamp('customer_confirmed_at'),
    startedAt: timestamp('started_at'),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_bookings_customer').on(table.customerId),
    index('idx_bookings_provider').on(table.providerId),
    index('idx_bookings_status').on(table.status),
  ],
);

// 15. conversations
export const conversations = pgTable('conversations', {
  id: uuid('id').defaultRandom().primaryKey(),
  bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
  jobRequestId: uuid('job_request_id').references(() => jobRequests.id, { onDelete: 'set null' }),
  subject: text('subject').notNull(),
  lastMessageAt: timestamp('last_message_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 16. conversation_participants
export const conversationParticipants = pgTable(
  'conversation_participants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    conversationId: uuid('conversation_id')
      .references(() => conversations.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    lastReadAt: timestamp('last_read_at'),
  },
  (table) => [
    uniqueIndex('uq_conv_participant').on(table.conversationId, table.userId),
  ],
);

// 17. messages
export const messages = pgTable(
  'messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    conversationId: uuid('conversation_id')
      .references(() => conversations.id, { onDelete: 'cascade' })
      .notNull(),
    senderId: uuid('sender_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    body: text('body').notNull(),
    attachmentUrl: text('attachment_url'),
    bookingRef: text('booking_ref'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_messages_conv').on(table.conversationId)],
);

// 18. payments
export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id)
      .notNull(),
    bookingId: uuid('booking_id').references(() => bookings.id),
    subscriptionId: uuid('subscription_id'),
    provider: text('provider').notNull().default('paystack'), // paystack | flutterwave
    reference: text('reference').notNull().unique(),
    purpose: text('purpose').notNull(), // booking | subscription
    amountNgn: integer('amount_ngn').notNull(),
    currency: text('currency').notNull().default('NGN'),
    status: text('status').notNull().default('pending'), // pending | verified | failed | refunded
    gatewayResponse: jsonb('gateway_response'),
    verifiedAt: timestamp('verified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_payments_user').on(table.userId),
    index('idx_payments_booking').on(table.bookingId),
  ],
);

// 19. commission_transactions (unique bookingId prevents duplicate commission records)
export const commissionTransactions = pgTable(
  'commission_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .references(() => bookings.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    paymentId: uuid('payment_id')
      .references(() => payments.id)
      .notNull(),
    providerId: uuid('provider_id')
      .references(() => providerProfiles.id)
      .notNull(),
    grossAmountNgn: integer('gross_amount_ngn').notNull(),
    commissionRatePercent: numeric('commission_rate_percent', { precision: 5, scale: 2 }).notNull(),
    commissionAmountNgn: integer('commission_amount_ngn').notNull(),
    providerNetAmountNgn: integer('provider_net_amount_ngn').notNull(),
    status: text('status').notNull().default('recorded'), // recorded | settled | reversed
    payoutStatus: text('payout_status').notNull().default('pending_bank'), // split_settled | transferred | pending_bank | queued
    payoutReference: text('payout_reference'),
    payoutDestinationLabel: text('payout_destination_label'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_commission_provider').on(table.providerId)],
);

// 20. subscription_plans
export const subscriptionPlans = pgTable('subscription_plans', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(), // free | pro | business
  nameEn: text('name_en').notNull(),
  nameHa: text('name_ha').notNull(),
  priceMonthlyNgn: integer('price_monthly_ngn').notNull(),
  maxPortfolioImages: integer('max_portfolio_images').notNull(),
  maxTeamMembers: integer('max_team_members').notNull().default(1),
  visibilityBoost: text('visibility_boost').notNull(),
  analyticsAccess: boolean('analytics_access').notNull().default(false),
  featuresJson: jsonb('features_json').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 21. subscriptions
export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerId: uuid('provider_id')
      .references(() => providerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    planId: uuid('plan_id')
      .references(() => subscriptionPlans.id)
      .notNull(),
    status: text('status').notNull().default('active'), // active | pending | cancelled | expired
    startsAt: timestamp('starts_at').defaultNow().notNull(),
    endsAt: timestamp('ends_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_subscriptions_provider').on(table.providerId)],
);

// 22. reviews
export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .references(() => bookings.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    customerId: uuid('customer_id')
      .references(() => users.id)
      .notNull(),
    providerId: uuid('provider_id')
      .references(() => providerProfiles.id)
      .notNull(),
    rating: integer('rating').notNull(),
    comment: text('comment').notNull(),
    moderationStatus: text('moderation_status').notNull().default('published'), // published | hidden | flagged
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_reviews_provider').on(table.providerId)],
);

// 23. disputes
export const disputes = pgTable(
  'disputes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .references(() => bookings.id, { onDelete: 'cascade' })
      .notNull(),
    openedByUserId: uuid('opened_by_user_id')
      .references(() => users.id)
      .notNull(),
    reason: text('reason').notNull(),
    details: text('details').notNull(),
    status: text('status').notNull().default('open'), // open | investigating | resolved | dismissed
    resolutionNotes: text('resolution_notes'),
    resolvedByUserId: uuid('resolved_by_user_id').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at'),
  },
  (table) => [index('idx_disputes_status').on(table.status)],
);

// 24. notifications
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(), // booking | quote | payment | system | verification
    title: text('title').notNull(),
    body: text('body').notNull(),
    linkPath: text('link_path'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_notifications_user').on(table.userId)],
);

// 25. saved_providers
export const savedProviders = pgTable(
  'saved_providers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    providerId: uuid('provider_id')
      .references(() => providerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_saved_provider').on(table.customerId, table.providerId)],
);

// 26. admin_roles
export const adminRoles = pgTable('admin_roles', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(),
  permissions: jsonb('permissions').notNull(), // array of permission strings
  description: text('description').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 27. admin_users
export const adminUsers = pgTable('admin_users', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  roleId: uuid('role_id')
    .references(() => adminRoles.id)
    .notNull(),
  isSuperAdmin: boolean('is_super_admin').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 28. admin_audit_logs
export const adminAuditLogs = pgTable(
  'admin_audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    adminUserId: uuid('admin_user_id')
      .references(() => users.id)
      .notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id'),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_audit_admin').on(table.adminUserId)],
);

// Supporting platform_settings & otp_codes tables
export const platformSettings = pgTable('platform_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const otpCodes = pgTable(
  'otp_codes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    phoneOrEmail: text('phone_or_email').notNull(),
    codeHash: text('code_hash').notNull(),
    purpose: text('purpose').notNull().default('verify_phone'), // verify_phone | reset_password
    expiresAt: timestamp('expires_at').notNull(),
    consumedAt: timestamp('consumed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_otp_target').on(table.phoneOrEmail)],
);
