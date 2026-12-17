import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import * as dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { and, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';

import { db } from './src/db/index.ts';
import {
  adminAuditLogs,
  adminRoles,
  adminUsers,
  bookings,
  categories,
  commissionTransactions,
  conversationParticipants,
  conversations,
  customerProfiles,
  disputes,
  jobRequestImages,
  jobRequests,
  messages,
  notifications,
  otpCodes,
  payments,
  platformSettings,
  providerPortfolio,
  providerProfiles,
  providerServices,
  providerSkills,
  quotes,
  reviews,
  savedProviders,
  subcategories,
  subscriptionPlans,
  subscriptions,
  users,
  verifications,
} from './src/db/schema.ts';
import { ensureSeeded, getPlatformCommissionRate } from './src/db/seed.ts';
import {
  clearSessionCookie,
  getAdminPasscodeStatus,
  hashOtp,
  hashPassword,
  optionalAuth,
  rateLimit,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  signSessionToken,
  verifyAdminPasscode,
  verifyPassword,
  type AuthRequest,
} from './src/server/auth.ts';
import {
  NIGERIAN_BANKS,
  finalizeVerifiedPayment,
  findBankNameByCode,
  getConfiguredGateways,
  initializeGatewayTransaction,
  isValidNuban,
  maskAccountNumber,
  provisionProviderPayoutGateway,
  resolveNigerianBankAccount,
  verifyFlutterwaveWebhookHash,
  verifyGatewayTransaction,
  verifyPaystackWebhookSignature,
  type PaymentGateway,
} from './src/server/payments.ts';
import {
  broadcastToConversation,
  broadcastToUser,
  setupWebSocketServer,
} from './src/server/websocket.ts';

dotenv.config();

const app = express();
app.set('trust proxy', 1);

// Capture raw body for Paystack webhook HMAC verification
app.use(
  express.json({
    limit: '4mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  }),
);

function handleDbError(res: express.Response, err: unknown, fallbackMsg: string) {
  console.error(fallbackMsg, err);
  res.status(500).json({ error: fallbackMsg });
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);
}

function isSafeImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2_200_000) return false;
  if (trimmed.startsWith('/src/assets/images/') || trimmed.startsWith('https://')) {
    return true;
  }
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
}

// ---------------------------------------------------------------------------
// 1. Health & Marketplace Bootstrap
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'aikiconnect', timestamp: new Date().toISOString() });
});

app.get('/api/marketplace/bootstrap', optionalAuth, async (_req, res) => {
  try {
    await ensureSeeded();

    const [cats, subs, plans, commissionRate] = await Promise.all([
      db.select().from(categories).where(eq(categories.isActive, true)).orderBy(categories.displayOrder),
      db.select().from(subcategories).where(eq(subcategories.isActive, true)).orderBy(subcategories.displayOrder),
      db.select().from(subscriptionPlans).where(eq(subscriptionPlans.isActive, true)).orderBy(subscriptionPlans.priceMonthlyNgn),
      getPlatformCommissionRate(),
    ]);

    const gateways = getConfiguredGateways();
    res.json({
      categories: cats,
      subcategories: subs,
      subscriptionPlans: plans,
      commissionRatePercent: commissionRate,
      gateways,
      banks: NIGERIAN_BANKS,
    });
  } catch (err) {
    handleDbError(res, err, 'Failed to load marketplace data.');
  }
});

app.get('/api/banks', (_req, res) => {
  res.json({ banks: NIGERIAN_BANKS });
});

// ---------------------------------------------------------------------------
// 2. Authentication, OTP & Admin Claim
// ---------------------------------------------------------------------------
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const u = req.authUser!;
    const [custProfile] = await db
      .select()
      .from(customerProfiles)
      .where(eq(customerProfiles.userId, u.id))
      .limit(1);

    const [provProfile] = await db
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.userId, u.id))
      .limit(1);

    let provServices: Array<typeof providerServices.$inferSelect> = [];
    let provSkills: Array<typeof providerSkills.$inferSelect> = [];
    let provPortfolio: Array<typeof providerPortfolio.$inferSelect> = [];
    let provVerifications: Array<typeof verifications.$inferSelect> = [];

    if (provProfile) {
      [provServices, provSkills, provPortfolio, provVerifications] = await Promise.all([
        db.select().from(providerServices).where(eq(providerServices.providerId, provProfile.id)),
        db.select().from(providerSkills).where(eq(providerSkills.providerId, provProfile.id)),
        db.select().from(providerPortfolio).where(eq(providerPortfolio.providerId, provProfile.id)),
        db.select().from(verifications).where(eq(verifications.providerId, provProfile.id)).orderBy(desc(verifications.createdAt)),
      ]);
    }

    const saved = await db
      .select({ providerId: savedProviders.providerId })
      .from(savedProviders)
      .where(eq(savedProviders.customerId, u.id));

    const [{ value: unreadNotifications }] = await db
      .select({ value: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, u.id), eq(notifications.isRead, false)));

    res.json({
      user: u,
      customerProfile: custProfile ?? null,
      providerProfile: provProfile
        ? {
            ...provProfile,
            services: provServices,
            skills: provSkills.map((s) => s.skillName),
            portfolio: provPortfolio,
            verifications: provVerifications,
          }
        : null,
      savedProviderIds: saved.map((s) => s.providerId),
      unreadNotifications: Number(unreadNotifications || 0),
    });
  } catch (err) {
    handleDbError(res, err, 'Failed to load user profile.');
  }
});

app.post('/api/auth/register', rateLimit(15, 60_000), async (req, res) => {
  try {
    await ensureSeeded();
    const {
      email,
      phone,
      password,
      fullName,
      role,
      language,
      state,
      lga,
      businessName,
      headline,
      bio,
      startingPriceNgn,
      subcategoryId,
      coverImageUrl,
      serviceNeighborhood,
      skills,
      payoutBankCode,
      payoutAccountNumber,
      payoutAccountName,
    } = req.body as {
      email?: string;
      phone?: string;
      password?: string;
      fullName?: string;
      role?: string;
      language?: string;
      state?: string;
      lga?: string;
      businessName?: string;
      headline?: string;
      bio?: string;
      startingPriceNgn?: number;
      subcategoryId?: string;
      coverImageUrl?: string;
      serviceNeighborhood?: string;
      skills?: string[];
      payoutBankCode?: string;
      payoutAccountNumber?: string;
      payoutAccountName?: string;
    };

    if (!email || !password || !fullName || password.length < 6) {
      res.status(400).json({ error: 'Full name, valid email, and password (6+ chars) are required.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const existing = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (existing.length > 0) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const selectedRole = role === 'provider' ? 'provider' : 'customer';
    const selectedLang = language === 'ha' ? 'ha' : 'en';
    const passwordHash = hashPassword(password);
    const localUid = `local:${crypto.randomUUID()}`;
    const validCoverUrl = isSafeImageUrl(coverImageUrl) ? coverImageUrl.trim() : null;

    let cleanBankCode: string | null = null;
    let cleanBankName: string | null = null;
    let cleanAccountNumber: string | null = null;
    let cleanAccountName: string | null = null;
    let subaccountCode: string | null = null;
    let recipientCode: string | null = null;

    if (selectedRole === 'provider' && payoutBankCode?.trim() && payoutAccountNumber?.trim()) {
      const bankName = findBankNameByCode(payoutBankCode.trim());
      if (!bankName || !isValidNuban(payoutAccountNumber)) {
        res.status(400).json({ error: 'Please select a valid Nigerian bank and enter a 10-digit account number.' });
        return;
      }
      cleanBankCode = payoutBankCode.trim();
      cleanBankName = bankName;
      cleanAccountNumber = payoutAccountNumber.trim();
      cleanAccountName = payoutAccountName?.trim() || businessName?.trim() || fullName.trim();

      const rate = await getPlatformCommissionRate();
      const provisioned = await provisionProviderPayoutGateway({
        businessName: businessName?.trim() || fullName.trim(),
        bankCode: cleanBankCode,
        accountNumber: cleanAccountNumber,
        accountName: cleanAccountName,
        percentageCharge: rate,
      });
      subaccountCode = provisioned.subaccountCode;
      recipientCode = provisioned.recipientCode;
    }

    const [created] = await db
      .insert(users)
      .values({
        uid: localUid,
        email: cleanEmail,
        phone: phone?.trim() || null,
        passwordHash,
        fullName: fullName.trim(),
        role: selectedRole,
        language: selectedLang,
      })
      .returning();

    await db.insert(customerProfiles).values({
      userId: created.id,
      preferredState: state || 'Kano',
      preferredLga: lga || 'Nassarawa',
    });

    if (selectedRole === 'provider') {
      const bizName = businessName?.trim() || fullName.trim();
      const baseSlug = slugify(bizName) || 'provider';
      const startPrice = Math.max(1000, Number(startingPriceNgn) || 15000);
      const [provProfile] = await db
        .insert(providerProfiles)
        .values({
          userId: created.id,
          slug: `${baseSlug}-${created.id.slice(0, 6)}`,
          businessName: bizName,
          headline: headline?.trim() || 'Skilled Service Professional on AikiConnect',
          bio:
            bio?.trim() ||
            'Skilled Nigerian service provider available for direct inquiries and Naira quotations.',
          coverImageUrl: validCoverUrl,
          startingPriceNgn: startPrice,
          serviceState: state || 'Kano',
          serviceLga: lga || 'Kano Municipal',
          serviceCity: state || 'Kano',
          serviceNeighborhood: serviceNeighborhood?.trim() || 'Central',
          payoutBankCode: cleanBankCode,
          payoutBankName: cleanBankName,
          payoutAccountNumber: cleanAccountNumber,
          payoutAccountName: cleanAccountName,
          paystackSubaccountCode: subaccountCode,
          paystackRecipientCode: recipientCode,
        })
        .returning();

      if (subcategoryId) {
        const [sub] = await db
          .select()
          .from(subcategories)
          .where(eq(subcategories.id, subcategoryId))
          .limit(1);
        if (sub) {
          await db.insert(providerServices).values({
            providerId: provProfile.id,
            categoryId: sub.categoryId,
            subcategoryId: sub.id,
            basePriceNgn: startPrice,
          });
        }
      }

      if (validCoverUrl) {
        await db.insert(providerPortfolio).values({
          providerId: provProfile.id,
          title: `${bizName} — Service Showcase`,
          description: headline?.trim() || bio?.trim() || 'Featured sample work.',
          imageUrl: validCoverUrl,
          locationLabel: `${lga || 'Kano'}, ${state || 'Kano'}`,
        });
      }

      if (Array.isArray(skills)) {
        for (const sk of skills.slice(0, 12)) {
          if (typeof sk === 'string' && sk.trim()) {
            await db.insert(providerSkills).values({
              providerId: provProfile.id,
              skillName: sk.trim(),
            });
          }
        }
      }
    }

    const token = signSessionToken(created.id, created.uid);
    setSessionCookie(res, req, token);
    res.status(201).json({
      token,
      user: {
        id: created.id,
        uid: created.uid,
        email: created.email,
        phone: created.phone,
        fullName: created.fullName,
        role: created.role,
        language: created.language,
        isPhoneVerified: created.isPhoneVerified,
        isAdmin: false,
      },
    });
  } catch (err) {
    handleDbError(res, err, 'Registration failed. Please try again.');
  }
});

app.post('/api/auth/login', rateLimit(20, 60_000), async (req, res) => {
  try {
    await ensureSeeded();
    const { identifier, password } = req.body as { identifier?: string; password?: string };
    if (!identifier || !password) {
      res.status(400).json({ error: 'Email/phone and password are required.' });
      return;
    }
    const clean = identifier.trim().toLowerCase();
    const matched = await db
      .select()
      .from(users)
      .where(or(eq(users.email, clean), eq(users.phone, identifier.trim())))
      .limit(1);

    const user = matched[0];
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({ error: 'This account has been deactivated.' });
      return;
    }

    const adminRow = await db.select().from(adminUsers).where(eq(adminUsers.userId, user.id)).limit(1);
    const token = signSessionToken(user.id, user.uid);
    setSessionCookie(res, req, token);
    res.json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        phone: user.phone,
        fullName: user.fullName,
        role: user.role,
        language: user.language,
        isPhoneVerified: user.isPhoneVerified,
        isAdmin: user.role === 'admin' || adminRow.length > 0,
      },
    });
  } catch (err) {
    handleDbError(res, err, 'Login failed. Please try again.');
  }
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

app.post('/api/auth/otp/send', rateLimit(8, 60_000), async (req, res) => {
  try {
    const { target, purpose } = req.body as { target?: string; purpose?: string };
    if (!target || target.trim().length < 5) {
      res.status(400).json({ error: 'Valid Nigerian phone number or email is required.' });
      return;
    }
    const code = String(crypto.randomInt(100000, 999999));
    const cleanTarget = target.trim().toLowerCase();
    await db.insert(otpCodes).values({
      phoneOrEmail: cleanTarget,
      codeHash: hashOtp(code),
      purpose: purpose === 'reset_password' ? 'reset_password' : 'verify_phone',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const smsConfigured = Boolean(process.env['TERMII_API_KEY'] || process.env['TWILIO_ACCOUNT_SID']);
    res.json({
      sent: true,
      message: smsConfigured
        ? 'OTP sent to your phone/email.'
        : 'OTP generated (SMS gateway key not set; preview verification code provided below for testing).',
      previewCode: process.env['NODE_ENV'] === 'production' && smsConfigured ? undefined : code,
    });
  } catch (err) {
    handleDbError(res, err, 'Could not generate OTP code.');
  }
});

app.post('/api/auth/otp/verify', rateLimit(12, 60_000), optionalAuth, async (req: AuthRequest, res) => {
  try {
    const { target, code } = req.body as { target?: string; code?: string };
    if (!target || !code) {
      res.status(400).json({ error: 'Target phone/email and 6-digit OTP code are required.' });
      return;
    }
    const cleanTarget = target.trim().toLowerCase();
    const recentCodes = await db
      .select()
      .from(otpCodes)
      .where(and(eq(otpCodes.phoneOrEmail, cleanTarget), eq(otpCodes.purpose, 'verify_phone')))
      .orderBy(desc(otpCodes.createdAt))
      .limit(3);

    const hashed = hashOtp(code.trim());
    const valid = recentCodes.find(
      (r) => !r.consumedAt && r.expiresAt.getTime() > Date.now() && r.codeHash === hashed,
    );
    if (!valid) {
      res.status(400).json({ error: 'Invalid or expired OTP code.' });
      return;
    }

    await db.update(otpCodes).set({ consumedAt: new Date() }).where(eq(otpCodes.id, valid.id));

    if (req.authUser) {
      await db
        .update(users)
        .set({ isPhoneVerified: true, phone: target.trim(), updatedAt: new Date() })
        .where(eq(users.id, req.authUser.id));

      const [prov] = await db
        .select()
        .from(providerProfiles)
        .where(eq(providerProfiles.userId, req.authUser.id))
        .limit(1);

      if (prov && prov.verificationLevel === 'unverified') {
        await db
          .update(providerProfiles)
          .set({ verificationLevel: 'phone_verified', updatedAt: new Date() })
          .where(eq(providerProfiles.id, prov.id));
      }
    }

    res.json({ verified: true });
  } catch (err) {
    handleDbError(res, err, 'OTP verification failed.');
  }
});

app.post('/api/auth/reset-password', rateLimit(8, 60_000), async (req, res) => {
  try {
    const { target, code, newPassword } = req.body as {
      target?: string;
      code?: string;
      newPassword?: string;
    };
    if (!target || !code || !newPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'Email/phone, OTP code, and new password (6+ chars) required.' });
      return;
    }
    const cleanTarget = target.trim().toLowerCase();
    const recentCodes = await db
      .select()
      .from(otpCodes)
      .where(and(eq(otpCodes.phoneOrEmail, cleanTarget), eq(otpCodes.purpose, 'reset_password')))
      .orderBy(desc(otpCodes.createdAt))
      .limit(3);

    const hashed = hashOtp(code.trim());
    const valid = recentCodes.find(
      (r) => !r.consumedAt && r.expiresAt.getTime() > Date.now() && r.codeHash === hashed,
    );
    if (!valid) {
      res.status(400).json({ error: 'Invalid or expired reset code.' });
      return;
    }

    await db.update(otpCodes).set({ consumedAt: new Date() }).where(eq(otpCodes.id, valid.id));
    await db
      .update(users)
      .set({ passwordHash: hashPassword(newPassword), updatedAt: new Date() })
      .where(or(eq(users.email, cleanTarget), eq(users.phone, target.trim())));

    res.json({ reset: true });
  } catch (err) {
    handleDbError(res, err, 'Password reset failed.');
  }
});

app.patch('/api/auth/role-language', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { role, language, fullName, phone } = req.body as {
      role?: string;
      language?: string;
      fullName?: string;
      phone?: string;
    };
    const u = req.authUser!;
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (role === 'customer' || role === 'provider') {
      updates.role = role;
    }
    if (language === 'en' || language === 'ha') {
      updates.language = language;
    }
    if (fullName?.trim()) updates.fullName = fullName.trim();
    if (phone?.trim()) updates.phone = phone.trim();

    await db.update(users).set(updates).where(eq(users.id, u.id));

    if (role === 'provider') {
      const existingProv = await db
        .select()
        .from(providerProfiles)
        .where(eq(providerProfiles.userId, u.id))
        .limit(1);
      if (existingProv.length === 0) {
        const baseSlug = slugify(u.fullName) || 'provider';
        await db.insert(providerProfiles).values({
          userId: u.id,
          slug: `${baseSlug}-${u.id.slice(0, 6)}`,
          businessName: u.fullName,
          headline: 'Service Provider on AikiConnect',
          bio: 'Skilled Nigerian professional available for bookings in Kano State.',
          serviceState: 'Kano',
          serviceLga: 'Kano Municipal',
          serviceCity: 'Kano',
          serviceNeighborhood: 'Central',
        });
      }
    }

    res.json({ updated: true });
  } catch (err) {
    handleDbError(res, err, 'Failed to update account settings.');
  }
});

app.get('/api/auth/admin-status', requireAuth, async (_req, res) => {
  try {
    const status = await getAdminPasscodeStatus();
    res.json(status);
  } catch (err) {
    handleDbError(res, err, 'Failed to inspect admin status.');
  }
});

app.post('/api/auth/admin-claim', requireAuth, rateLimit(8, 60_000), async (req: AuthRequest, res) => {
  try {
    const { passcode } = req.body as { passcode?: string };
    if (!passcode || passcode.length < 6) {
      res.status(400).json({ error: 'Passcode must be at least 6 characters.' });
      return;
    }

    const status = await getAdminPasscodeStatus();
    const u = req.authUser!;

    if (status.envConfigured || status.claimedInDb) {
      const ok = await verifyAdminPasscode(passcode);
      if (!ok) {
        res.status(403).json({ error: 'Invalid administrator passcode.' });
        return;
      }
    } else {
      // First-run atomic bootstrap claim
      const hash = hashPassword(passcode);
      await db
        .insert(platformSettings)
        .values({ key: 'admin_passcode_hash', value: hash })
        .onConflictDoNothing({ target: platformSettings.key });

      const verifyAfterRace = await verifyAdminPasscode(passcode);
      if (!verifyAfterRace) {
        res.status(409).json({ error: 'Admin passcode already claimed. Enter the existing passcode.' });
        return;
      }
    }

    const [superRole] = await db
      .select()
      .from(adminRoles)
      .where(eq(adminRoles.name, 'Super Admin'))
      .limit(1);

    if (superRole) {
      await db
        .insert(adminUsers)
        .values({ userId: u.id, roleId: superRole.id, isSuperAdmin: true })
        .onConflictDoNothing({ target: adminUsers.userId });
    }
    await db.update(users).set({ role: 'admin', updatedAt: new Date() }).where(eq(users.id, u.id));

    res.json({ isAdmin: true });
  } catch (err) {
    handleDbError(res, err, 'Admin verification failed.');
  }
});

// ---------------------------------------------------------------------------
// 3. Public Marketplace Search & SEO Provider Profiles
// ---------------------------------------------------------------------------
app.get('/api/providers', async (req, res) => {
  try {
    await ensureSeeded();
    const {
      q,
      categorySlug,
      subcategorySlug,
      state,
      lga,
      neighborhood,
      verifiedOnly,
      availableOnly,
      minRating,
      maxPrice,
    } = req.query as Record<string, string | undefined>;

    const conditions = [];
    if (state && state !== 'all') conditions.push(eq(providerProfiles.serviceState, state));
    if (lga && lga !== 'all') conditions.push(eq(providerProfiles.serviceLga, lga));
    if (neighborhood && neighborhood !== 'all') {
      conditions.push(ilike(providerProfiles.serviceNeighborhood, `%${neighborhood}%`));
    }
    if (availableOnly === 'true') conditions.push(eq(providerProfiles.isAvailable, true));
    if (verifiedOnly === 'true') {
      conditions.push(
        inArray(providerProfiles.verificationLevel, [
          'identity_verified',
          'credentials_verified',
          'business_verified',
        ]),
      );
    }
    if (minRating) {
      const r = Number(minRating);
      if (Number.isFinite(r)) {
        conditions.push(sql`CAST(${providerProfiles.ratingAvg} AS NUMERIC) >= ${r}`);
      }
    }
    if (maxPrice) {
      const mp = Number(maxPrice);
      if (Number.isFinite(mp) && mp > 0) {
        conditions.push(sql`${providerProfiles.startingPriceNgn} <= ${mp}`);
      }
    }
    if (q?.trim()) {
      const pattern = `%${q.trim()}%`;
      conditions.push(
        or(
          ilike(providerProfiles.businessName, pattern),
          ilike(providerProfiles.headline, pattern),
          ilike(providerProfiles.bio, pattern),
          ilike(providerProfiles.serviceLga, pattern),
          ilike(providerProfiles.serviceNeighborhood, pattern),
        ),
      );
    }

    const baseRows = await db
      .select({
        profile: providerProfiles,
        userFullName: users.fullName,
        avatarUrl: users.avatarUrl,
        userUid: users.uid,
      })
      .from(providerProfiles)
      .innerJoin(users, eq(providerProfiles.userId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(providerProfiles.ratingAvg), desc(providerProfiles.completedJobsCount));

    const providerIds = baseRows.map((r) => r.profile.id);
    if (providerIds.length === 0) {
      res.json({ providers: [] });
      return;
    }

    const [allServices, allSkills, allPortfolio, allCats, allSubs] = await Promise.all([
      db.select().from(providerServices).where(inArray(providerServices.providerId, providerIds)),
      db.select().from(providerSkills).where(inArray(providerSkills.providerId, providerIds)),
      db.select().from(providerPortfolio).where(inArray(providerPortfolio.providerId, providerIds)),
      db.select().from(categories),
      db.select().from(subcategories),
    ]);

    const catById = new Map(allCats.map((c) => [c.id, c]));
    const subById = new Map(allSubs.map((s) => [s.id, s]));

    let enriched = baseRows.map((row) => {
      const svcs = allServices
        .filter((s) => s.providerId === row.profile.id)
        .map((s) => ({
          id: s.id,
          categoryId: s.categoryId,
          subcategoryId: s.subcategoryId,
          categorySlug: catById.get(s.categoryId)?.slug ?? '',
          categoryNameEn: catById.get(s.categoryId)?.nameEn ?? '',
          categoryNameHa: catById.get(s.categoryId)?.nameHa ?? '',
          subcategorySlug: subById.get(s.subcategoryId)?.slug ?? '',
          subcategoryNameEn: subById.get(s.subcategoryId)?.nameEn ?? '',
          subcategoryNameHa: subById.get(s.subcategoryId)?.nameHa ?? '',
          requiresLicense: subById.get(s.subcategoryId)?.requiresLicense ?? false,
          basePriceNgn: s.basePriceNgn,
        }));

      const skills = allSkills
        .filter((sk) => sk.providerId === row.profile.id)
        .map((sk) => sk.skillName);

      const portfolio = allPortfolio.filter((pt) => pt.providerId === row.profile.id);

      const {
        payoutBankCode: _bc,
        payoutBankName: _bn,
        payoutAccountNumber: _an,
        payoutAccountName: _aname,
        paystackSubaccountCode: _sub,
        paystackRecipientCode: _rec,
        ...publicProfile
      } = row.profile;

      return {
        ...publicProfile,
        fullName: row.userFullName,
        avatarUrl: row.avatarUrl,
        coverImageUrl: row.profile.coverImageUrl || portfolio[0]?.imageUrl || null,
        isSampleListing: row.userUid.startsWith('seed-'),
        services: svcs,
        skills,
        portfolio,
      };
    });

    if (categorySlug && categorySlug !== 'all') {
      enriched = enriched.filter((p) => p.services.some((s) => s.categorySlug === categorySlug));
    }
    if (subcategorySlug && subcategorySlug !== 'all') {
      enriched = enriched.filter((p) => p.services.some((s) => s.subcategorySlug === subcategorySlug));
    }

    // Prioritize real registered workers, then Pro/Business visibility boost, then rating
    const tierWeight: Record<string, number> = { business: 3, pro: 2, free: 1 };
    enriched.sort((a, b) => {
      if (a.isSampleListing !== b.isSampleListing) {
        return a.isSampleListing ? 1 : -1;
      }
      const tw = (tierWeight[b.subscriptionTier] ?? 1) - (tierWeight[a.subscriptionTier] ?? 1);
      if (tw !== 0) return tw;
      return Number(b.ratingAvg) - Number(a.ratingAvg);
    });

    res.json({ providers: enriched });
  } catch (err) {
    handleDbError(res, err, 'Failed to search service professionals.');
  }
});

app.get('/api/providers/:slug', async (req, res) => {
  try {
    await ensureSeeded();
    const { slug } = req.params;
    const rows = await db
      .select({
        profile: providerProfiles,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        userUid: users.uid,
      })
      .from(providerProfiles)
      .innerJoin(users, eq(providerProfiles.userId, users.id))
      .where(eq(providerProfiles.slug, slug))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Professional profile not found.' });
      return;
    }

    const p = rows[0].profile;
    const [svcs, skills, portfolio, revs, allCats, allSubs] = await Promise.all([
      db.select().from(providerServices).where(eq(providerServices.providerId, p.id)),
      db.select().from(providerSkills).where(eq(providerSkills.providerId, p.id)),
      db.select().from(providerPortfolio).where(eq(providerPortfolio.providerId, p.id)),
      db
        .select({
          id: reviews.id,
          rating: reviews.rating,
          comment: reviews.comment,
          createdAt: reviews.createdAt,
          customerName: users.fullName,
        })
        .from(reviews)
        .innerJoin(users, eq(reviews.customerId, users.id))
        .where(and(eq(reviews.providerId, p.id), eq(reviews.moderationStatus, 'published')))
        .orderBy(desc(reviews.createdAt)),
      db.select().from(categories),
      db.select().from(subcategories),
    ]);

    const catById = new Map(allCats.map((c) => [c.id, c]));
    const subById = new Map(allSubs.map((s) => [s.id, s]));

    const {
      payoutBankCode: _bc,
      payoutBankName: _bn,
      payoutAccountNumber: _an,
      payoutAccountName: _aname,
      paystackSubaccountCode: _sub,
      paystackRecipientCode: _rec,
      ...publicProfile
    } = p;

    res.json({
      provider: {
        ...publicProfile,
        fullName: rows[0].fullName,
        avatarUrl: rows[0].avatarUrl,
        coverImageUrl: p.coverImageUrl || portfolio[0]?.imageUrl || null,
        isSampleListing: rows[0].userUid.startsWith('seed-'),
        services: svcs.map((s) => ({
          ...s,
          categoryNameEn: catById.get(s.categoryId)?.nameEn ?? '',
          categoryNameHa: catById.get(s.categoryId)?.nameHa ?? '',
          subcategoryNameEn: subById.get(s.subcategoryId)?.nameEn ?? '',
          subcategoryNameHa: subById.get(s.subcategoryId)?.nameHa ?? '',
          requiresLicense: subById.get(s.subcategoryId)?.requiresLicense ?? false,
        })),
        skills: skills.map((sk) => sk.skillName),
        portfolio,
        reviews: revs,
      },
    });
  } catch (err) {
    handleDbError(res, err, 'Failed to fetch professional profile.');
  }
});

// ---------------------------------------------------------------------------
// 4. Customer Saved Providers, Job Requests & Quotes
// ---------------------------------------------------------------------------
app.post('/api/saved-providers/:providerId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const providerId = String(req.params.providerId);
    const customerId = req.authUser!.id;
    const existing = await db
      .select()
      .from(savedProviders)
      .where(and(eq(savedProviders.customerId, customerId), eq(savedProviders.providerId, providerId)))
      .limit(1);

    if (existing[0]) {
      await db.delete(savedProviders).where(eq(savedProviders.id, existing[0].id));
      res.json({ saved: false });
      return;
    }

    await db.insert(savedProviders).values({ customerId, providerId });
    res.json({ saved: true });
  } catch (err) {
    handleDbError(res, err, 'Could not update saved providers.');
  }
});

app.get('/api/jobs', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const u = req.authUser!;
    const scope = req.query['scope'];

    const [provProfile] = await db
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.userId, u.id))
      .limit(1);

    const rows =
      scope === 'marketplace' || u.role === 'provider'
        ? await db
            .select()
            .from(jobRequests)
            .where(or(eq(jobRequests.status, 'Open'), eq(jobRequests.status, 'Quoted')))
            .orderBy(desc(jobRequests.createdAt))
        : await db
            .select()
            .from(jobRequests)
            .where(eq(jobRequests.customerId, u.id))
            .orderBy(desc(jobRequests.createdAt));

    const jobIds = rows.map((j) => j.id);
    const allQuotes =
      jobIds.length > 0
        ? await db
            .select({
              quote: quotes,
              businessName: providerProfiles.businessName,
              verificationLevel: providerProfiles.verificationLevel,
              ratingAvg: providerProfiles.ratingAvg,
              slug: providerProfiles.slug,
            })
            .from(quotes)
            .innerJoin(providerProfiles, eq(quotes.providerId, providerProfiles.id))
            .where(inArray(quotes.jobRequestId, jobIds))
            .orderBy(desc(quotes.createdAt))
        : [];

    const allImages =
      jobIds.length > 0
        ? await db.select().from(jobRequestImages).where(inArray(jobRequestImages.jobRequestId, jobIds))
        : [];

    const allCats = await db.select().from(categories);
    const allSubs = await db.select().from(subcategories);
    const catMap = new Map(allCats.map((c) => [c.id, c]));
    const subMap = new Map(allSubs.map((s) => [s.id, s]));

    const jobsWithDetails = rows
      .map((j) => ({
        ...j,
        isDirectForMe: Boolean(provProfile && j.targetProviderId === provProfile.id),
        categoryNameEn: catMap.get(j.categoryId)?.nameEn ?? '',
        categoryNameHa: catMap.get(j.categoryId)?.nameHa ?? '',
        subcategoryNameEn: j.subcategoryId ? subMap.get(j.subcategoryId)?.nameEn ?? '' : '',
        images: allImages.filter((im) => im.jobRequestId === j.id),
        quotes: allQuotes
          .filter((q) => q.quote.jobRequestId === j.id)
          .filter((q) => {
            if (j.customerId === u.id || u.isAdmin) return true;
            return provProfile ? q.quote.providerId === provProfile.id : false;
          })
          .map((q) => ({
            ...q.quote,
            businessName: q.businessName,
            verificationLevel: q.verificationLevel,
            ratingAvg: q.ratingAvg,
            providerSlug: q.slug,
          })),
      }))
      .sort((a, b) => Number(b.isDirectForMe) - Number(a.isDirectForMe));

    res.json({ jobs: jobsWithDetails });
  } catch (err) {
    handleDbError(res, err, 'Failed to load job requests.');
  }
});

app.post('/api/jobs', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const {
      categoryId,
      subcategoryId,
      targetProviderId,
      title,
      description,
      state,
      lga,
      city,
      neighborhood,
      budgetNgn,
      preferredDate,
      imageUrls,
    } = req.body as {
      categoryId?: string;
      subcategoryId?: string;
      targetProviderId?: string;
      title?: string;
      description?: string;
      state?: string;
      lga?: string;
      city?: string;
      neighborhood?: string;
      budgetNgn?: number;
      preferredDate?: string;
      imageUrls?: string[];
    };

    if (!categoryId || !title?.trim() || !description?.trim() || !budgetNgn || Number(budgetNgn) < 1000) {
      res.status(400).json({ error: 'Category, title, description, and valid NGN budget (₦1,000+) are required.' });
      return;
    }

    const [created] = await db
      .insert(jobRequests)
      .values({
        customerId: u.id,
        targetProviderId: targetProviderId || null,
        categoryId,
        subcategoryId: subcategoryId || null,
        title: title.trim(),
        description: description.trim(),
        state: state || 'Kano',
        lga: lga || 'Nassarawa',
        city: city || state || 'Kano',
        neighborhood: neighborhood || 'Central',
        budgetNgn: Math.round(Number(budgetNgn)),
        preferredDate: preferredDate || null,
        status: 'Open',
      })
      .returning();

    if (Array.isArray(imageUrls)) {
      for (const rawUrl of imageUrls.slice(0, 4)) {
        if (typeof rawUrl === 'string' && (rawUrl.startsWith('https://') || rawUrl.startsWith('data:image/'))) {
          await db.insert(jobRequestImages).values({
            jobRequestId: created.id,
            imageUrl: rawUrl,
          });
        }
      }
    }

    if (targetProviderId) {
      const [prov] = await db
        .select()
        .from(providerProfiles)
        .where(eq(providerProfiles.id, targetProviderId))
        .limit(1);
      if (prov) {
        await db.insert(notifications).values({
          userId: prov.userId,
          type: 'booking',
          title: 'New Direct Service Request',
          body: `${u.fullName} requested "${created.title}" in ${created.lga}, ${created.state}.`,
          linkPath: '/dashboard',
        });
        broadcastToUser(prov.userId, 'notification:new', { title: 'New Service Request' });
      }
    }

    res.status(201).json({ job: created });
  } catch (err) {
    handleDbError(res, err, 'Failed to publish job request.');
  }
});

app.post('/api/quotes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const { jobRequestId, amountNgn, estimatedDays, message } = req.body as {
      jobRequestId?: string;
      amountNgn?: number;
      estimatedDays?: number;
      message?: string;
    };

    const [prov] = await db
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.userId, u.id))
      .limit(1);

    if (!prov) {
      res.status(403).json({ error: 'Create a Service Provider profile before submitting quotations.' });
      return;
    }

    if (!jobRequestId || !amountNgn || Number(amountNgn) < 1000 || !message?.trim()) {
      res.status(400).json({ error: 'Job ID, quotation amount (₦1,000+), and proposal message are required.' });
      return;
    }

    const [job] = await db.select().from(jobRequests).where(eq(jobRequests.id, jobRequestId)).limit(1);
    if (!job) {
      res.status(404).json({ error: 'Job request not found.' });
      return;
    }

    const [created] = await db
      .insert(quotes)
      .values({
        jobRequestId,
        providerId: prov.id,
        amountNgn: Math.round(Number(amountNgn)),
        estimatedDays: Math.max(1, Number(estimatedDays) || 2),
        message: message.trim(),
        status: 'pending',
      })
      .returning();

    if (job.status === 'Open') {
      await db
        .update(jobRequests)
        .set({ status: 'Quoted', updatedAt: new Date() })
        .where(eq(jobRequests.id, job.id));
    }

    await db.insert(notifications).values({
      userId: job.customerId,
      type: 'quote',
      title: 'New Quotation Received',
      body: `${prov.businessName} quoted ₦${created.amountNgn.toLocaleString('en-NG')} for "${job.title}".`,
      linkPath: '/dashboard',
    });
    broadcastToUser(job.customerId, 'quote:new', { jobId: job.id, quoteId: created.id });

    res.status(201).json({ quote: created });
  } catch (err) {
    handleDbError(res, err, 'Failed to submit quotation.');
  }
});

app.post('/api/quotes/:quoteId/accept', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const quoteId = String(req.params.quoteId);

    const [quote] = await db.select().from(quotes).where(eq(quotes.id, quoteId)).limit(1);
    if (!quote) {
      res.status(404).json({ error: 'Quotation not found.' });
      return;
    }

    const [job] = await db
      .select()
      .from(jobRequests)
      .where(eq(jobRequests.id, quote.jobRequestId))
      .limit(1);

    if (!job || job.customerId !== u.id) {
      res.status(403).json({ error: 'Only the customer who posted this job can accept a quotation.' });
      return;
    }

    await db.update(quotes).set({ status: 'accepted' }).where(eq(quotes.id, quote.id));
    await db
      .update(quotes)
      .set({ status: 'rejected' })
      .where(and(eq(quotes.jobRequestId, job.id), sql`${quotes.id} != ${quote.id}`));

    await db
      .update(jobRequests)
      .set({ status: 'Accepted', updatedAt: new Date() })
      .where(eq(jobRequests.id, job.id));

    const bookingCode = `AKC-${(job.state || 'KNO').slice(0, 3).toUpperCase()}-${crypto.randomInt(1000, 9999)}`;
    const [booking] = await db
      .insert(bookings)
      .values({
        bookingCode,
        jobRequestId: job.id,
        quoteId: quote.id,
        customerId: u.id,
        providerId: quote.providerId,
        agreedAmountNgn: quote.amountNgn,
        status: 'Accepted',
        paymentStatus: 'unpaid',
      })
      .returning();

    const [prov] = await db
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.id, quote.providerId))
      .limit(1);

    if (prov) {
      const [conv] = await db
        .insert(conversations)
        .values({
          bookingId: booking.id,
          jobRequestId: job.id,
          subject: `${bookingCode} — ${job.title}`,
        })
        .returning();

      await db.insert(conversationParticipants).values([
        { conversationId: conv.id, userId: u.id },
        { conversationId: conv.id, userId: prov.userId },
      ]);

      await db.insert(messages).values({
        conversationId: conv.id,
        senderId: u.id,
        body: `Booking ${bookingCode} confirmed for ₦${quote.amountNgn.toLocaleString('en-NG')}. Let's coordinate schedule here.`,
        bookingRef: bookingCode,
      });

      await db.insert(notifications).values({
        userId: prov.userId,
        type: 'booking',
        title: 'Quotation Accepted — New Booking',
        body: `${u.fullName} accepted your ₦${quote.amountNgn.toLocaleString('en-NG')} quote (${bookingCode}).`,
        linkPath: '/dashboard',
      });
      broadcastToUser(prov.userId, 'booking:updated', { bookingId: booking.id });
    }

    res.status(201).json({ booking });
  } catch (err) {
    handleDbError(res, err, 'Failed to accept quotation.');
  }
});

// ---------------------------------------------------------------------------
// 5. Bookings, Reviews & Disputes
// ---------------------------------------------------------------------------
app.get('/api/bookings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const [prov] = await db
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.userId, u.id))
      .limit(1);

    const rows = await db
      .select({
        booking: bookings,
        jobTitle: jobRequests.title,
        jobState: jobRequests.state,
        jobLga: jobRequests.lga,
        jobNeighborhood: jobRequests.neighborhood,
        providerBusinessName: providerProfiles.businessName,
        providerSlug: providerProfiles.slug,
        customerName: users.fullName,
      })
      .from(bookings)
      .innerJoin(jobRequests, eq(bookings.jobRequestId, jobRequests.id))
      .innerJoin(providerProfiles, eq(bookings.providerId, providerProfiles.id))
      .innerJoin(users, eq(bookings.customerId, users.id))
      .where(
        prov
          ? or(eq(bookings.customerId, u.id), eq(bookings.providerId, prov.id))
          : eq(bookings.customerId, u.id),
      )
      .orderBy(desc(bookings.createdAt));

    const bookingIds = rows.map((r) => r.booking.id);
    const [allReviews, allCommissions] =
      bookingIds.length > 0
        ? await Promise.all([
            db.select().from(reviews).where(inArray(reviews.bookingId, bookingIds)),
            db.select().from(commissionTransactions).where(inArray(commissionTransactions.bookingId, bookingIds)),
          ])
        : [[], []];

    const reviewSet = new Set(allReviews.map((r) => r.bookingId));
    const commMap = new Map(allCommissions.map((c) => [c.bookingId, c]));

    res.json({
      bookings: rows.map((r) => ({
        ...r.booking,
        jobTitle: r.jobTitle,
        location: `${r.jobNeighborhood}, ${r.jobLga}, ${r.jobState}`,
        providerBusinessName: r.providerBusinessName,
        providerSlug: r.providerSlug,
        customerName: r.customerName,
        hasReview: reviewSet.has(r.booking.id),
        commission: commMap.get(r.booking.id) ?? null,
      })),
    });
  } catch (err) {
    handleDbError(res, err, 'Failed to load bookings.');
  }
});

app.patch('/api/bookings/:bookingId/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const bookingId = String(req.params.bookingId);
    const { status } = req.body as { status?: string };

    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const [prov] = await db
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.id, booking.providerId))
      .limit(1);

    const isCustomer = booking.customerId === u.id;
    const isProvider = prov?.userId === u.id;
    if (!isCustomer && !isProvider && !u.isAdmin) {
      res.status(403).json({ error: 'Access denied to this booking.' });
      return;
    }

    const allowed = ['Confirmed', 'In Progress', 'Completed', 'Cancelled'];
    if (!status || !allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid booking status transition.' });
      return;
    }

    const updates: Partial<typeof bookings.$inferInsert> = { status, updatedAt: new Date() };
    if (status === 'In Progress') {
      if (!isProvider && !u.isAdmin) {
        res.status(403).json({ error: 'Only the service provider can start the job.' });
        return;
      }
      updates.startedAt = new Date();
    } else if (status === 'Completed') {
      if (isProvider) {
        updates.completedAt = new Date();
      }
      if (isCustomer) {
        updates.customerConfirmedAt = new Date();
        if (!booking.completedAt) updates.completedAt = new Date();
        await db
          .update(providerProfiles)
          .set({ completedJobsCount: sql`${providerProfiles.completedJobsCount} + 1` })
          .where(eq(providerProfiles.id, booking.providerId));
      }
    }

    await db.update(bookings).set(updates).where(eq(bookings.id, booking.id));
    await db
      .update(jobRequests)
      .set({ status, updatedAt: new Date() })
      .where(eq(jobRequests.id, booking.jobRequestId));

    const notifyTarget = isCustomer ? prov?.userId : booking.customerId;
    if (notifyTarget) {
      await db.insert(notifications).values({
        userId: notifyTarget,
        type: 'booking',
        title: `Booking ${booking.bookingCode} Updated`,
        body: `Booking status changed to ${status}.`,
        linkPath: '/dashboard',
      });
      broadcastToUser(notifyTarget, 'booking:updated', { bookingId: booking.id, status });
    }

    res.json({ updated: true, status });
  } catch (err) {
    handleDbError(res, err, 'Failed to update booking status.');
  }
});

app.post('/api/bookings/:bookingId/review', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const bookingId = String(req.params.bookingId);
    const { rating, comment } = req.body as { rating?: number; comment?: string };

    if (!rating || rating < 1 || rating > 5 || !comment?.trim()) {
      res.status(400).json({ error: 'Rating (1–5) and review comment are required.' });
      return;
    }

    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    if (!booking || booking.customerId !== u.id) {
      res.status(403).json({ error: 'Only the booking customer can submit a review.' });
      return;
    }
    if (booking.status !== 'Completed') {
      res.status(400).json({ error: 'Reviews can only be submitted after job completion.' });
      return;
    }

    await db.insert(reviews).values({
      bookingId: booking.id,
      customerId: u.id,
      providerId: booking.providerId,
      rating: Math.round(rating),
      comment: comment.trim(),
      moderationStatus: 'published',
    });

    const stats = await db
      .select({
        avg: sql<string>`ROUND(AVG(${reviews.rating}), 2)`,
        cnt: count(),
      })
      .from(reviews)
      .where(and(eq(reviews.providerId, booking.providerId), eq(reviews.moderationStatus, 'published')));

    if (stats[0]) {
      await db
        .update(providerProfiles)
        .set({
          ratingAvg: stats[0].avg || '5.00',
          reviewCount: Number(stats[0].cnt || 1),
        })
        .where(eq(providerProfiles.id, booking.providerId));
    }

    res.status(201).json({ reviewed: true });
  } catch (err) {
    handleDbError(res, err, 'Could not save review (one review per booking).');
  }
});

app.post('/api/bookings/:bookingId/dispute', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const bookingId = String(req.params.bookingId);
    const { reason, details } = req.body as { reason?: string; details?: string };
    if (!reason?.trim() || !details?.trim()) {
      res.status(400).json({ error: 'Dispute reason and details are required.' });
      return;
    }

    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    await db.insert(disputes).values({
      bookingId: booking.id,
      openedByUserId: u.id,
      reason: reason.trim(),
      details: details.trim(),
      status: 'open',
    });

    await db
      .update(bookings)
      .set({ status: 'Disputed', updatedAt: new Date() })
      .where(eq(bookings.id, booking.id));

    res.status(201).json({ disputed: true });
  } catch (err) {
    handleDbError(res, err, 'Failed to submit dispute report.');
  }
});

// ---------------------------------------------------------------------------
// 6. Provider Profile, Portfolio, Verification & Earnings
// ---------------------------------------------------------------------------
app.put('/api/provider/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const {
      businessName,
      headline,
      bio,
      coverImageUrl,
      yearsExperience,
      hourlyRateNgn,
      startingPriceNgn,
      serviceState,
      serviceLga,
      serviceCity,
      serviceNeighborhood,
      isAvailable,
      availabilitySchedule,
      skills,
      subcategoryIds,
    } = req.body as {
      businessName?: string;
      headline?: string;
      bio?: string;
      coverImageUrl?: string;
      yearsExperience?: number;
      hourlyRateNgn?: number;
      startingPriceNgn?: number;
      serviceState?: string;
      serviceLga?: string;
      serviceCity?: string;
      serviceNeighborhood?: string;
      isAvailable?: boolean;
      availabilitySchedule?: string;
      skills?: string[];
      subcategoryIds?: string[];
    };

    if (!businessName?.trim() || !headline?.trim() || !bio?.trim()) {
      res.status(400).json({ error: 'Business name, headline, and bio are required.' });
      return;
    }

    const validCoverUrl = isSafeImageUrl(coverImageUrl) ? coverImageUrl.trim() : undefined;

    const existing = await db
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.userId, u.id))
      .limit(1);

    let profileId: string;
    if (existing[0]) {
      profileId = existing[0].id;
      await db
        .update(providerProfiles)
        .set({
          businessName: businessName.trim(),
          headline: headline.trim(),
          bio: bio.trim(),
          ...(validCoverUrl ? { coverImageUrl: validCoverUrl } : {}),
          yearsExperience: Math.max(0, Number(yearsExperience) || 1),
          hourlyRateNgn: Math.max(500, Number(hourlyRateNgn) || 5000),
          startingPriceNgn: Math.max(1000, Number(startingPriceNgn) || 15000),
          serviceState: serviceState || 'Kano',
          serviceLga: serviceLga || 'Kano Municipal',
          serviceCity: serviceCity || serviceState || 'Kano',
          serviceNeighborhood: serviceNeighborhood || 'Central',
          isAvailable: isAvailable ?? true,
          availabilitySchedule: availabilitySchedule || 'Mon–Sat, 8:00 AM – 6:00 PM',
          updatedAt: new Date(),
        })
        .where(eq(providerProfiles.id, profileId));
    } else {
      const slug = `${slugify(businessName) || 'pro'}-${u.id.slice(0, 6)}`;
      const [created] = await db
        .insert(providerProfiles)
        .values({
          userId: u.id,
          slug,
          businessName: businessName.trim(),
          headline: headline.trim(),
          bio: bio.trim(),
          coverImageUrl: validCoverUrl || null,
          yearsExperience: Math.max(0, Number(yearsExperience) || 1),
          hourlyRateNgn: Math.max(500, Number(hourlyRateNgn) || 5000),
          startingPriceNgn: Math.max(1000, Number(startingPriceNgn) || 15000),
          serviceState: serviceState || 'Kano',
          serviceLga: serviceLga || 'Kano Municipal',
          serviceCity: serviceCity || serviceState || 'Kano',
          serviceNeighborhood: serviceNeighborhood || 'Central',
          isAvailable: isAvailable ?? true,
          availabilitySchedule: availabilitySchedule || 'Mon–Sat, 8:00 AM – 6:00 PM',
        })
        .returning();
      profileId = created.id;
    }

    if (validCoverUrl) {
      const [{ value: portCount }] = await db
        .select({ value: count() })
        .from(providerPortfolio)
        .where(eq(providerPortfolio.providerId, profileId));
      if (Number(portCount) === 0) {
        await db.insert(providerPortfolio).values({
          providerId: profileId,
          title: `${businessName.trim()} — Featured Work`,
          description: headline.trim(),
          imageUrl: validCoverUrl,
          locationLabel: `${serviceLga || 'Kano'}, ${serviceState || 'Kano'}`,
        });
      }
    }

    await db.update(users).set({ role: 'provider', updatedAt: new Date() }).where(eq(users.id, u.id));

    if (Array.isArray(skills)) {
      await db.delete(providerSkills).where(eq(providerSkills.providerId, profileId));
      for (const s of skills.slice(0, 15)) {
        if (s.trim()) {
          await db.insert(providerSkills).values({ providerId: profileId, skillName: s.trim() });
        }
      }
    }

    if (Array.isArray(subcategoryIds) && subcategoryIds.length > 0) {
      const subs = await db
        .select()
        .from(subcategories)
        .where(inArray(subcategories.id, subcategoryIds));
      await db.delete(providerServices).where(eq(providerServices.providerId, profileId));
      for (const sub of subs) {
        await db.insert(providerServices).values({
          providerId: profileId,
          categoryId: sub.categoryId,
          subcategoryId: sub.id,
          basePriceNgn: Math.max(1000, Number(startingPriceNgn) || 15000),
        });
      }
    }

    res.json({ updated: true, profileId });
  } catch (err) {
    handleDbError(res, err, 'Failed to save provider profile.');
  }
});

app.post('/api/provider/portfolio', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const { title, description, imageUrl, locationLabel } = req.body as {
      title?: string;
      description?: string;
      imageUrl?: string;
      locationLabel?: string;
    };

    const [prov] = await db
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.userId, u.id))
      .limit(1);

    if (!prov) {
      res.status(404).json({ error: 'Provider profile not found.' });
      return;
    }

    if (!title?.trim() || !imageUrl?.trim()) {
      res.status(400).json({ error: 'Project title and image URL are required.' });
      return;
    }

    const [plan] = await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.code, prov.subscriptionTier))
      .limit(1);

    const maxAllowed = plan?.maxPortfolioImages ?? 4;
    const [{ value: currentCount }] = await db
      .select({ value: count() })
      .from(providerPortfolio)
      .where(eq(providerPortfolio.providerId, prov.id));

    if (Number(currentCount) >= maxAllowed) {
      res.status(403).json({
        error: `Portfolio limit reached (${maxAllowed} images on ${prov.subscriptionTier.toUpperCase()} plan). Upgrade to add more.`,
      });
      return;
    }

    const [item] = await db
      .insert(providerPortfolio)
      .values({
        providerId: prov.id,
        title: title.trim(),
        description: description?.trim() || null,
        imageUrl: imageUrl.trim(),
        locationLabel: locationLabel?.trim() || `${prov.serviceLga}, ${prov.serviceState}`,
      })
      .returning();

    res.status(201).json({ item });
  } catch (err) {
    handleDbError(res, err, 'Failed to add portfolio item.');
  }
});

app.post('/api/provider/verification', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const { requestedLevel, documentType, documentRef } = req.body as {
      requestedLevel?: string;
      documentType?: string;
      documentRef?: string;
    };

    const [prov] = await db
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.userId, u.id))
      .limit(1);

    if (!prov) {
      res.status(404).json({ error: 'Create a provider profile before submitting verification documents.' });
      return;
    }

    if (!requestedLevel || !documentType || !documentRef?.trim()) {
      res.status(400).json({ error: 'Verification level, document type, and reference number are required.' });
      return;
    }

    const [created] = await db
      .insert(verifications)
      .values({
        providerId: prov.id,
        requestedLevel,
        documentType,
        documentRef: documentRef.trim(),
        status: 'pending',
      })
      .returning();

    res.status(201).json({ verification: created });
  } catch (err) {
    handleDbError(res, err, 'Failed to submit verification request.');
  }
});

app.post('/api/provider/bank-resolve', requireAuth, rateLimit(15, 60_000), async (req: AuthRequest, res) => {
  try {
    const { bankCode, accountNumber } = req.body as { bankCode?: string; accountNumber?: string };
    if (!bankCode || !accountNumber) {
      res.status(400).json({ error: 'Bank and 10-digit account number are required.' });
      return;
    }
    const resolved = await resolveNigerianBankAccount(bankCode.trim(), accountNumber.trim());
    res.json(resolved);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not verify bank account.' });
  }
});

app.put('/api/provider/payout-account', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const { bankCode, accountNumber, accountName } = req.body as {
      bankCode?: string;
      accountNumber?: string;
      accountName?: string;
    };

    if (!bankCode || !accountNumber || !isValidNuban(accountNumber)) {
      res.status(400).json({ error: 'Select a valid Nigerian bank and enter a 10-digit NUBAN account number.' });
      return;
    }
    const bankName = findBankNameByCode(bankCode.trim());
    if (!bankName) {
      res.status(400).json({ error: 'Unsupported Nigerian bank selected.' });
      return;
    }

    const cleanNumber = accountNumber.trim();
    const resolved = await resolveNigerianBankAccount(bankCode.trim(), cleanNumber).catch(() => null);
    const verifiedAccountName = resolved?.accountName || accountName?.trim() || u.fullName;

    let [prov] = await db
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.userId, u.id))
      .limit(1);

    if (!prov) {
      const [created] = await db
        .insert(providerProfiles)
        .values({
          userId: u.id,
          slug: `${slugify(u.fullName) || 'pro'}-${u.id.slice(0, 6)}`,
          businessName: u.fullName,
          headline: 'Service Provider on AikiConnect',
          bio: 'Skilled Nigerian professional available for bookings.',
          serviceState: 'Kano',
          serviceLga: 'Kano Municipal',
          serviceCity: 'Kano',
          serviceNeighborhood: 'Central',
        })
        .returning();
      prov = created;
    }

    const commissionRate = await getPlatformCommissionRate();
    const { subaccountCode, recipientCode } = await provisionProviderPayoutGateway({
      businessName: prov.businessName,
      bankCode: bankCode.trim(),
      accountNumber: cleanNumber,
      accountName: verifiedAccountName,
      percentageCharge: commissionRate,
    });

    await db
      .update(providerProfiles)
      .set({
        payoutBankCode: bankCode.trim(),
        payoutBankName: bankName,
        payoutAccountNumber: cleanNumber,
        payoutAccountName: verifiedAccountName,
        paystackSubaccountCode: subaccountCode || prov.paystackSubaccountCode,
        paystackRecipientCode: recipientCode || prov.paystackRecipientCode,
        updatedAt: new Date(),
      })
      .where(eq(providerProfiles.id, prov.id));

    await db.update(users).set({ role: 'provider', updatedAt: new Date() }).where(eq(users.id, u.id));

    res.json({
      saved: true,
      payoutAccount: {
        bankCode: bankCode.trim(),
        bankName,
        accountNumber: cleanNumber,
        maskedAccountNumber: maskAccountNumber(cleanNumber),
        accountName: verifiedAccountName,
        hasAutoSplit: Boolean(subaccountCode || prov.paystackSubaccountCode),
      },
    });
  } catch (err) {
    handleDbError(res, err, 'Failed to save payout bank account.');
  }
});

app.get('/api/provider/earnings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const [prov] = await db
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.userId, u.id))
      .limit(1);

    if (!prov) {
      res.json({ earnings: null });
      return;
    }

    const ledger = await db
      .select({
        tx: commissionTransactions,
        bookingCode: bookings.bookingCode,
      })
      .from(commissionTransactions)
      .innerJoin(bookings, eq(commissionTransactions.bookingId, bookings.id))
      .where(eq(commissionTransactions.providerId, prov.id))
      .orderBy(desc(commissionTransactions.createdAt));

    const grossTotal = ledger.reduce((acc, r) => acc + r.tx.grossAmountNgn, 0);
    const commissionTotal = ledger.reduce((acc, r) => acc + r.tx.commissionAmountNgn, 0);
    const netTotal = ledger.reduce((acc, r) => acc + r.tx.providerNetAmountNgn, 0);

    res.json({
      earnings: {
        grossTotalNgn: grossTotal,
        commissionTotalNgn: commissionTotal,
        netTotalNgn: netTotal,
        subscriptionTier: prov.subscriptionTier,
        payoutAccount: prov.payoutAccountNumber
          ? {
              bankCode: prov.payoutBankCode,
              bankName: prov.payoutBankName,
              maskedAccountNumber: maskAccountNumber(prov.payoutAccountNumber),
              accountName: prov.payoutAccountName,
              hasAutoSplit: Boolean(prov.paystackSubaccountCode),
            }
          : null,
        transactions: ledger.map((r) => ({ ...r.tx, bookingCode: r.bookingCode })),
      },
    });
  } catch (err) {
    handleDbError(res, err, 'Failed to load provider earnings.');
  }
});

// ---------------------------------------------------------------------------
// 7. Real-Time Messaging & Notifications
// ---------------------------------------------------------------------------
app.get('/api/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const myParts = await db
      .select({ conversationId: conversationParticipants.conversationId })
      .from(conversationParticipants)
      .where(eq(conversationParticipants.userId, u.id));

    const convIds = myParts.map((p) => p.conversationId);
    if (convIds.length === 0) {
      res.json({ conversations: [] });
      return;
    }

    const [convs, allParts, recentMsgs] = await Promise.all([
      db.select().from(conversations).where(inArray(conversations.id, convIds)).orderBy(desc(conversations.lastMessageAt)),
      db
        .select({
          conversationId: conversationParticipants.conversationId,
          userId: users.id,
          fullName: users.fullName,
          role: users.role,
        })
        .from(conversationParticipants)
        .innerJoin(users, eq(conversationParticipants.userId, users.id))
        .where(inArray(conversationParticipants.conversationId, convIds)),
      db.select().from(messages).where(inArray(messages.conversationId, convIds)).orderBy(desc(messages.createdAt)),
    ]);

    const otherUserIds = Array.from(
      new Set(allParts.filter((p) => p.userId !== u.id).map((p) => p.userId)),
    );
    const linkedJobIds = convs
      .map((c) => c.jobRequestId)
      .filter((id): id is string => Boolean(id));

    const [otherCustProfs, otherProvProfs, linkedJobs, linkedQuotes] = await Promise.all([
      otherUserIds.length > 0
        ? db.select().from(customerProfiles).where(inArray(customerProfiles.userId, otherUserIds))
        : [],
      otherUserIds.length > 0
        ? db.select().from(providerProfiles).where(inArray(providerProfiles.userId, otherUserIds))
        : [],
      linkedJobIds.length > 0
        ? db.select().from(jobRequests).where(inArray(jobRequests.id, linkedJobIds))
        : [],
      linkedJobIds.length > 0
        ? db
            .select({
              quote: quotes,
              businessName: providerProfiles.businessName,
              verificationLevel: providerProfiles.verificationLevel,
              ratingAvg: providerProfiles.ratingAvg,
              slug: providerProfiles.slug,
            })
            .from(quotes)
            .innerJoin(providerProfiles, eq(quotes.providerId, providerProfiles.id))
            .where(inArray(quotes.jobRequestId, linkedJobIds))
            .orderBy(desc(quotes.createdAt))
        : [],
    ]);

    const custLocMap = new Map(
      otherCustProfs.map((cp) => [cp.userId, `${cp.preferredLga}, ${cp.preferredState}`]),
    );
    const provInfoMap = new Map(
      otherProvProfs.map((pp) => [
        pp.userId,
        {
          businessName: pp.businessName,
          location: `${pp.serviceNeighborhood}, ${pp.serviceLga}, ${pp.serviceState}`,
        },
      ]),
    );
    const jobMap = new Map(linkedJobs.map((j) => [j.id, j]));

    res.json({
      conversations: convs.map((c) => {
        const other = allParts.find((p) => p.conversationId === c.id && p.userId !== u.id);
        const convMsgs = recentMsgs.filter((m) => m.conversationId === c.id);
        const lastMsg = convMsgs[0];
        const unreadCount = convMsgs.filter((m) => m.senderId !== u.id && !m.isRead).length;
        const job = c.jobRequestId ? jobMap.get(c.jobRequestId) : undefined;
        const provInfo = other ? provInfoMap.get(other.userId) : undefined;

        const locationLabel = job
          ? `${job.neighborhood}, ${job.lga}, ${job.state}`
          : other?.role === 'provider' && provInfo
          ? provInfo.location
          : other
          ? custLocMap.get(other.userId) || 'Kano State'
          : 'Kano State';

        return {
          ...c,
          counterpartyUserId: other?.userId,
          counterpartyName:
            other?.role === 'provider' && provInfo
              ? provInfo.businessName
              : other?.fullName || 'AikiConnect Member',
          counterpartyRole: other?.role || 'customer',
          counterpartyLocation: locationLabel,
          serviceNeeded: job?.title || c.subject,
          budgetNgn: job?.budgetNgn ?? null,
          unreadCount,
          lastMessage: lastMsg?.body || '',
          quotes: c.jobRequestId
            ? linkedQuotes
                .filter((q) => q.quote.jobRequestId === c.jobRequestId)
                .map((q) => ({
                  ...q.quote,
                  businessName: q.businessName,
                  verificationLevel: q.verificationLevel,
                  ratingAvg: q.ratingAvg,
                  providerSlug: q.slug,
                }))
            : [],
        };
      }),
    });
  } catch (err) {
    handleDbError(res, err, 'Failed to load conversations.');
  }
});

app.post('/api/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const { recipientUserId, subject, initialMessage, serviceNeeded, clientLocation } = req.body as {
      recipientUserId?: string;
      subject?: string;
      initialMessage?: string;
      serviceNeeded?: string;
      clientLocation?: string;
    };
    if (!recipientUserId) {
      res.status(400).json({ error: 'Recipient user ID is required.' });
      return;
    }

    const myConvRows = await db
      .select({ conversationId: conversationParticipants.conversationId })
      .from(conversationParticipants)
      .where(eq(conversationParticipants.userId, u.id));
    const theirConvRows = await db
      .select({ conversationId: conversationParticipants.conversationId })
      .from(conversationParticipants)
      .where(eq(conversationParticipants.userId, recipientUserId));

    const theirSet = new Set(theirConvRows.map((r) => r.conversationId));
    const existingConvId = myConvRows.find((r) => theirSet.has(r.conversationId))?.conversationId;

    const cleanSubject =
      serviceNeeded?.trim()
        ? `${serviceNeeded.trim()}${clientLocation?.trim() ? ` (${clientLocation.trim()})` : ''}`
        : subject?.trim() || 'Direct Service Inquiry';

    if (existingConvId) {
      const [existingConv] = await db
        .select()
        .from(conversations)
        .where(eq(conversations.id, existingConvId))
        .limit(1);

      if (initialMessage?.trim()) {
        const [msg] = await db
          .insert(messages)
          .values({
            conversationId: existingConvId,
            senderId: u.id,
            body: initialMessage.trim(),
          })
          .returning();
        await db
          .update(conversations)
          .set({ lastMessageAt: new Date(), subject: cleanSubject })
          .where(eq(conversations.id, existingConvId));
        broadcastToConversation(existingConvId, 'message:new', { ...msg, senderName: u.fullName });
        broadcastToUser(recipientUserId, 'notification:new', {
          title: `New message from ${u.fullName}`,
          conversationId: existingConvId,
        });
      }
      res.json({ conversation: existingConv });
      return;
    }

    const [conv] = await db
      .insert(conversations)
      .values({ subject: cleanSubject })
      .returning();

    await db.insert(conversationParticipants).values([
      { conversationId: conv.id, userId: u.id },
      { conversationId: conv.id, userId: recipientUserId },
    ]);

    if (initialMessage?.trim()) {
      await db.insert(messages).values({
        conversationId: conv.id,
        senderId: u.id,
        body: initialMessage.trim(),
      });
    }

    await db.insert(notifications).values({
      userId: recipientUserId,
      type: 'booking',
      title: `New Message from ${u.fullName}`,
      body: `${cleanSubject}: ${(initialMessage || 'Sent a direct inquiry').slice(0, 90)}`,
      linkPath: '/dashboard',
    });
    broadcastToUser(recipientUserId, 'notification:new', {
      title: `New message from ${u.fullName}`,
      conversationId: conv.id,
    });

    res.status(201).json({ conversation: conv });
  } catch (err) {
    handleDbError(res, err, 'Could not start conversation.');
  }
});

app.post('/api/conversations/:id/quote', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const conversationId = String(req.params.id);
    const { amountNgn, estimatedDays, message } = req.body as {
      amountNgn?: number;
      estimatedDays?: number;
      message?: string;
    };

    if (!amountNgn || Number(amountNgn) < 1000 || !message?.trim()) {
      res.status(400).json({ error: 'Valid NGN quotation amount (₦1,000+) and description are required.' });
      return;
    }

    const [prov] = await db
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.userId, u.id))
      .limit(1);
    if (!prov) {
      res.status(403).json({ error: 'Only a registered worker can send quotations.' });
      return;
    }

    const parts = await db
      .select()
      .from(conversationParticipants)
      .where(eq(conversationParticipants.conversationId, conversationId));
    if (!parts.some((p) => p.userId === u.id)) {
      res.status(403).json({ error: 'Not a participant in this conversation.' });
      return;
    }
    const clientPart = parts.find((p) => p.userId !== u.id);
    if (!clientPart) {
      res.status(400).json({ error: 'Client not found in conversation.' });
      return;
    }

    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    let jobId = conv.jobRequestId;
    if (!jobId) {
      const [firstCat] = await db.select().from(categories).limit(1);
      const [custProf] = await db
        .select()
        .from(customerProfiles)
        .where(eq(customerProfiles.userId, clientPart.userId))
        .limit(1);

      const [createdJob] = await db
        .insert(jobRequests)
        .values({
          customerId: clientPart.userId,
          targetProviderId: prov.id,
          categoryId: firstCat.id,
          title: conv.subject || `Service with ${prov.businessName}`,
          description: message.trim(),
          state: custProf?.preferredState || prov.serviceState,
          lga: custProf?.preferredLga || prov.serviceLga,
          city: custProf?.preferredState || prov.serviceCity,
          neighborhood: 'Direct Inquiry',
          budgetNgn: Math.round(Number(amountNgn)),
          status: 'Quoted',
        })
        .returning();
      jobId = createdJob.id;
      await db.update(conversations).set({ jobRequestId: jobId }).where(eq(conversations.id, conversationId));
    }

    const [quote] = await db
      .insert(quotes)
      .values({
        jobRequestId: jobId,
        providerId: prov.id,
        amountNgn: Math.round(Number(amountNgn)),
        estimatedDays: Math.max(1, Number(estimatedDays) || 2),
        message: message.trim(),
        status: 'pending',
      })
      .returning();

    const [chatMsg] = await db
      .insert(messages)
      .values({
        conversationId,
        senderId: u.id,
        body: `Official Quotation Sent: ₦${quote.amountNgn.toLocaleString('en-NG')} (${quote.estimatedDays} days) — ${quote.message}`,
      })
      .returning();

    await db
      .update(conversations)
      .set({ lastMessageAt: new Date() })
      .where(eq(conversations.id, conversationId));

    await db.insert(notifications).values({
      userId: clientPart.userId,
      type: 'quote',
      title: `Quotation from ${prov.businessName}`,
      body: `₦${quote.amountNgn.toLocaleString('en-NG')} quoted for "${conv.subject}". Accept & pay safely in chat.`,
      linkPath: '/dashboard',
    });

    broadcastToConversation(conversationId, 'message:new', { ...chatMsg, senderName: u.fullName });
    broadcastToUser(clientPart.userId, 'quote:new', { jobId, quoteId: quote.id });

    res.status(201).json({ quote, jobRequestId: jobId });
  } catch (err) {
    handleDbError(res, err, 'Failed to send in-chat quotation.');
  }
});

app.get('/api/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const conversationId = String(req.params.id);

    const participant = await db
      .select()
      .from(conversationParticipants)
      .where(
        and(
          eq(conversationParticipants.conversationId, conversationId),
          eq(conversationParticipants.userId, u.id),
        ),
      )
      .limit(1);

    if (participant.length === 0) {
      res.status(403).json({ error: 'Not a participant in this conversation.' });
      return;
    }

    const msgs = await db
      .select({
        message: messages,
        senderName: users.fullName,
      })
      .from(messages)
      .innerJoin(users, eq(messages.senderId, users.id))
      .where(eq(messages.conversationId, conversationId))
      .orderBy(messages.createdAt);

    await db
      .update(messages)
      .set({ isRead: true })
      .where(and(eq(messages.conversationId, conversationId), sql`${messages.senderId} != ${u.id}`));

    res.json({
      messages: msgs.map((m) => ({
        ...m.message,
        senderName: m.senderName,
      })),
    });
  } catch (err) {
    handleDbError(res, err, 'Failed to load messages.');
  }
});

app.post('/api/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const conversationId = String(req.params.id);
    const { body, attachmentUrl, bookingRef } = req.body as {
      body?: string;
      attachmentUrl?: string;
      bookingRef?: string;
    };

    if (!body?.trim() && !attachmentUrl) {
      res.status(400).json({ error: 'Message text or image attachment is required.' });
      return;
    }

    const parts = await db
      .select()
      .from(conversationParticipants)
      .where(eq(conversationParticipants.conversationId, conversationId));

    if (!parts.some((p) => p.userId === u.id)) {
      res.status(403).json({ error: 'Not a participant in this conversation.' });
      return;
    }

    const [created] = await db
      .insert(messages)
      .values({
        conversationId,
        senderId: u.id,
        body: body?.trim() || 'Sent an attachment',
        attachmentUrl: attachmentUrl || null,
        bookingRef: bookingRef || null,
      })
      .returning();

    await db
      .update(conversations)
      .set({ lastMessageAt: new Date() })
      .where(eq(conversations.id, conversationId));

    const payload = { ...created, senderName: u.fullName };
    broadcastToConversation(conversationId, 'message:new', payload);

    for (const p of parts) {
      if (p.userId !== u.id) {
        broadcastToUser(p.userId, 'notification:new', {
          title: `New message from ${u.fullName}`,
          conversationId,
        });
      }
    }

    res.status(201).json({ message: payload });
  } catch (err) {
    handleDbError(res, err, 'Failed to send message.');
  }
});

app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.authUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    res.json({ notifications: rows });
  } catch (err) {
    handleDbError(res, err, 'Failed to load notifications.');
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.authUser!.id));
    res.json({ ok: true });
  } catch (err) {
    handleDbError(res, err, 'Failed to update notifications.');
  }
});

// ---------------------------------------------------------------------------
// 8. Nigerian Payments (Paystack & Flutterwave) & Subscriptions
// ---------------------------------------------------------------------------
app.get('/api/payments/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(payments)
      .where(eq(payments.userId, req.authUser!.id))
      .orderBy(desc(payments.createdAt));
    res.json({ payments: rows });
  } catch (err) {
    handleDbError(res, err, 'Failed to fetch payment history.');
  }
});

app.post('/api/payments/initialize', requireAuth, rateLimit(15, 60_000), async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const { purpose, bookingId, planCode, gateway } = req.body as {
      purpose?: 'booking' | 'subscription';
      bookingId?: string;
      planCode?: string;
      gateway?: PaymentGateway;
    };

    const selectedGateway: PaymentGateway = gateway === 'flutterwave' ? 'flutterwave' : 'paystack';
    let amountNgn = 0;
    let subscriptionId: string | null = null;
    let targetBookingId: string | null = null;

    if (purpose === 'booking') {
      if (!bookingId) {
        res.status(400).json({ error: 'Booking ID is required.' });
        return;
      }
      const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
      if (!booking || booking.customerId !== u.id) {
        res.status(403).json({ error: 'Booking not found or access denied.' });
        return;
      }
      if (booking.paymentStatus === 'paid') {
        res.status(400).json({ error: 'This booking has already been paid.' });
        return;
      }
      amountNgn = booking.agreedAmountNgn;
      targetBookingId = booking.id;
    } else if (purpose === 'subscription') {
      if (!planCode) {
        res.status(400).json({ error: 'Subscription plan code is required.' });
        return;
      }
      const [prov] = await db
        .select()
        .from(providerProfiles)
        .where(eq(providerProfiles.userId, u.id))
        .limit(1);
      if (!prov) {
        res.status(403).json({ error: 'Provider profile required for subscriptions.' });
        return;
      }
      const [plan] = await db
        .select()
        .from(subscriptionPlans)
        .where(eq(subscriptionPlans.code, planCode))
        .limit(1);
      if (!plan) {
        res.status(404).json({ error: 'Subscription plan not found.' });
        return;
      }

      if (plan.priceMonthlyNgn === 0) {
        const [freeSub] = await db
          .insert(subscriptions)
          .values({
            providerId: prov.id,
            planId: plan.id,
            status: 'active',
            endsAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
          })
          .returning();
        await db
          .update(providerProfiles)
          .set({ subscriptionTier: plan.code, updatedAt: new Date() })
          .where(eq(providerProfiles.id, prov.id));
        res.json({ activatedFreePlan: true, subscription: freeSub });
        return;
      }

      amountNgn = plan.priceMonthlyNgn;
      const [pendingSub] = await db
        .insert(subscriptions)
        .values({
          providerId: prov.id,
          planId: plan.id,
          status: 'pending',
          endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        })
        .returning();
      subscriptionId = pendingSub.id;
    } else {
      res.status(400).json({ error: 'Invalid payment purpose.' });
      return;
    }

    const reference = `AKC-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const [paymentRecord] = await db
      .insert(payments)
      .values({
        userId: u.id,
        bookingId: targetBookingId,
        subscriptionId,
        provider: selectedGateway,
        reference,
        purpose,
        amountNgn,
        currency: 'NGN',
        status: 'pending',
      })
      .returning();

    const origin = process.env['APP_URL'] || `${req.protocol}://${req.get('host')}`;
    const callbackUrl = `${origin}/?paymentRef=${encodeURIComponent(reference)}&gateway=${selectedGateway}`;

    let subaccountCodeForSplit: string | null = null;
    if (purpose === 'booking' && targetBookingId) {
      const [bk] = await db.select().from(bookings).where(eq(bookings.id, targetBookingId)).limit(1);
      if (bk) {
        const [prov] = await db
          .select({ paystackSubaccountCode: providerProfiles.paystackSubaccountCode })
          .from(providerProfiles)
          .where(eq(providerProfiles.id, bk.providerId))
          .limit(1);
        subaccountCodeForSplit = prov?.paystackSubaccountCode ?? null;
      }
    }

    try {
      const initResult = await initializeGatewayTransaction({
        gateway: selectedGateway,
        email: u.email,
        amountNgn,
        reference,
        callbackUrl,
        metadata: { paymentId: paymentRecord.id, purpose, bookingId: targetBookingId, subscriptionId },
        subaccountCode: subaccountCodeForSplit,
      });
      res.json({
        paymentId: paymentRecord.id,
        reference: initResult.reference,
        authorizationUrl: initResult.authorizationUrl,
        gateway: selectedGateway,
      });
    } catch (gwErr) {
      const msg = gwErr instanceof Error ? gwErr.message : 'Payment gateway error';
      if (msg === 'PAYSTACK_NOT_CONFIGURED' || msg === 'FLUTTERWAVE_NOT_CONFIGURED') {
        res.status(503).json({
          error:
            selectedGateway === 'paystack'
              ? 'Paystack is not configured yet. Add PAYSTACK_SECRET_KEY in Settings -> Secrets to enable live NGN checkout.'
              : 'Flutterwave is not configured yet. Add FLUTTERWAVE_SECRET_KEY in Settings -> Secrets to enable live NGN checkout.',
          missingCredential: selectedGateway === 'paystack' ? 'PAYSTACK_SECRET_KEY' : 'FLUTTERWAVE_SECRET_KEY',
          reference,
        });
        return;
      }
      res.status(502).json({ error: msg });
    }
  } catch (err) {
    handleDbError(res, err, 'Failed to initialize payment.');
  }
});

app.post('/api/payments/verify', requireAuth, rateLimit(15, 60_000), async (req: AuthRequest, res) => {
  try {
    const { reference, transactionId } = req.body as { reference?: string; transactionId?: string };
    if (!reference) {
      res.status(400).json({ error: 'Payment reference is required.' });
      return;
    }

    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.reference, reference))
      .limit(1);

    if (!payment || (payment.userId !== req.authUser!.id && !req.authUser!.isAdmin)) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }

    if (payment.status === 'verified') {
      res.json({ verified: true, payment });
      return;
    }

    const gateway = payment.provider === 'flutterwave' ? 'flutterwave' : 'paystack';
    const result = await verifyGatewayTransaction(
      gateway,
      payment.reference,
      payment.amountNgn,
      transactionId,
    );

    if (!result.verified) {
      await db
        .update(payments)
        .set({ status: 'failed', gatewayResponse: result.gatewayPayload })
        .where(eq(payments.id, payment.id));
      res.status(402).json({ verified: false, error: 'Payment not confirmed by payment gateway.' });
      return;
    }

    await finalizeVerifiedPayment(payment.id, result.gatewayPayload);
    res.json({ verified: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Verification failed';
    if (msg === 'PAYSTACK_NOT_CONFIGURED' || msg === 'FLUTTERWAVE_NOT_CONFIGURED') {
      res.status(503).json({ error: 'Payment gateway secret key is not configured on the server.' });
      return;
    }
    handleDbError(res, err, 'Payment verification failed.');
  }
});

app.post('/api/webhooks/paystack', async (req, res) => {
  try {
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
    const signature = req.headers['x-paystack-signature'] as string | undefined;
    if (!rawBody || !verifyPaystackWebhookSignature(rawBody, signature)) {
      res.status(401).json({ error: 'Invalid Paystack webhook signature.' });
      return;
    }

    const event = req.body as { event?: string; data?: { reference?: string; [k: string]: unknown } };
    if (event.event === 'charge.success' && event.data?.reference) {
      const [payment] = await db
        .select()
        .from(payments)
        .where(eq(payments.reference, event.data.reference))
        .limit(1);
      if (payment) {
        await finalizeVerifiedPayment(payment.id, event.data);
      }
    }
    res.status(200).json({ received: true });
  } catch (err) {
    handleDbError(res, err, 'Paystack webhook handling failed.');
  }
});

app.post('/api/webhooks/flutterwave', async (req, res) => {
  try {
    const hash = req.headers['verif-hash'] as string | undefined;
    if (!verifyFlutterwaveWebhookHash(hash)) {
      res.status(401).json({ error: 'Invalid Flutterwave webhook signature.' });
      return;
    }

    const payload = req.body as { event?: string; data?: { tx_ref?: string; status?: string; [k: string]: unknown } };
    if (payload.event === 'charge.completed' && payload.data?.status === 'successful' && payload.data.tx_ref) {
      const [payment] = await db
        .select()
        .from(payments)
        .where(eq(payments.reference, payload.data.tx_ref))
        .limit(1);
      if (payment) {
        await finalizeVerifiedPayment(payment.id, payload.data);
      }
    }
    res.status(200).json({ received: true });
  } catch (err) {
    handleDbError(res, err, 'Flutterwave webhook handling failed.');
  }
});

// ---------------------------------------------------------------------------
// 9. Administrator Dashboard API
// ---------------------------------------------------------------------------
app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [
      allUsers,
      allProviders,
      pendingVerifs,
      allCategories,
      allSubcategories,
      allBookings,
      allPayments,
      allCommissions,
      allPlans,
      allDisputes,
      allReviews,
      allRoles,
      auditLogs,
      commissionRate,
    ] = await Promise.all([
      db.select({
        id: users.id,
        email: users.email,
        phone: users.phone,
        fullName: users.fullName,
        role: users.role,
        isPhoneVerified: users.isPhoneVerified,
        isActive: users.isActive,
        createdAt: users.createdAt,
      }).from(users).orderBy(desc(users.createdAt)),
      db.select().from(providerProfiles).orderBy(desc(providerProfiles.createdAt)),
      db
        .select({
          verification: verifications,
          businessName: providerProfiles.businessName,
          slug: providerProfiles.slug,
        })
        .from(verifications)
        .innerJoin(providerProfiles, eq(verifications.providerId, providerProfiles.id))
        .orderBy(desc(verifications.createdAt)),
      db.select().from(categories).orderBy(categories.displayOrder),
      db.select().from(subcategories).orderBy(subcategories.displayOrder),
      db.select().from(bookings).orderBy(desc(bookings.createdAt)),
      db.select().from(payments).orderBy(desc(payments.createdAt)),
      db.select().from(commissionTransactions).orderBy(desc(commissionTransactions.createdAt)),
      db.select().from(subscriptionPlans).orderBy(subscriptionPlans.priceMonthlyNgn),
      db.select().from(disputes).orderBy(desc(disputes.createdAt)),
      db.select().from(reviews).orderBy(desc(reviews.createdAt)),
      db.select().from(adminRoles),
      db.select().from(adminAuditLogs).orderBy(desc(adminAuditLogs.createdAt)).limit(40),
      getPlatformCommissionRate(),
    ]);

    const verifiedProvidersCount = allProviders.filter((p) => p.verificationLevel !== 'unverified').length;
    const activeBookingsCount = allBookings.filter((b) =>
      ['Accepted', 'Confirmed', 'In Progress'].includes(b.status),
    ).length;
    const completedJobsCount = allBookings.filter((b) => b.status === 'Completed').length;
    const totalRevenueNgn = allPayments
      .filter((p) => p.status === 'verified')
      .reduce((sum, p) => sum + p.amountNgn, 0);
    const totalCommissionNgn = allCommissions.reduce((sum, c) => sum + c.commissionAmountNgn, 0);

    res.json({
      kpis: {
        totalUsers: allUsers.length,
        totalProviders: allProviders.length,
        verifiedProviders: verifiedProvidersCount,
        activeBookings: activeBookingsCount,
        completedJobs: completedJobsCount,
        totalRevenueNgn,
        totalCommissionNgn,
        commissionRatePercent: commissionRate,
      },
      users: allUsers,
      providers: allProviders,
      verifications: pendingVerifs.map((v) => ({
        ...v.verification,
        businessName: v.businessName,
        providerSlug: v.slug,
      })),
      categories: allCategories,
      subcategories: allSubcategories,
      bookings: allBookings,
      payments: allPayments,
      commissions: allCommissions,
      subscriptionPlans: allPlans,
      disputes: allDisputes,
      reviews: allReviews,
      adminRoles: allRoles,
      auditLogs,
    });
  } catch (err) {
    handleDbError(res, err, 'Failed to load admin overview.');
  }
});

app.post('/api/admin/verifications/:id/review', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params.id);
    const { decision, notes, licenseNumber } = req.body as {
      decision?: 'approved' | 'rejected';
      notes?: string;
      licenseNumber?: string;
    };

    const [verif] = await db.select().from(verifications).where(eq(verifications.id, id)).limit(1);
    if (!verif) {
      res.status(404).json({ error: 'Verification request not found.' });
      return;
    }

    const status = decision === 'approved' ? 'approved' : 'rejected';
    await db
      .update(verifications)
      .set({
        status,
        reviewerUserId: req.authUser!.id,
        reviewerNotes: notes?.trim() || null,
        reviewedAt: new Date(),
      })
      .where(eq(verifications.id, id));

    const [prov] = await db
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.id, verif.providerId))
      .limit(1);

    if (prov && status === 'approved') {
      const updates: Partial<typeof providerProfiles.$inferInsert> = {
        verificationLevel: verif.requestedLevel,
        updatedAt: new Date(),
      };
      if (verif.requestedLevel === 'credentials_verified') {
        updates.isLicensedRegulated = true;
        updates.licenseNumber = licenseNumber?.trim() || verif.documentRef;
      }
      await db.update(providerProfiles).set(updates).where(eq(providerProfiles.id, prov.id));

      await db.insert(notifications).values({
        userId: prov.userId,
        type: 'verification',
        title: 'Verification Approved',
        body: `Your ${verif.documentType} verification has been approved (${verif.requestedLevel.replace('_', ' ')}).`,
        linkPath: '/dashboard',
      });
    }

    await db.insert(adminAuditLogs).values({
      adminUserId: req.authUser!.id,
      action: `verification:${status}`,
      targetType: 'verification',
      targetId: id,
      metadata: { requestedLevel: verif.requestedLevel, notes },
    });

    res.json({ updated: true, status });
  } catch (err) {
    handleDbError(res, err, 'Failed to process verification review.');
  }
});

app.patch('/api/admin/settings/commission', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { ratePercent } = req.body as { ratePercent?: number };
    const parsed = Number(ratePercent);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 40) {
      res.status(400).json({ error: 'Commission rate must be between 0% and 40%.' });
      return;
    }

    await db
      .insert(platformSettings)
      .values({ key: 'commission_rate_percent', value: String(parsed) })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: String(parsed), updatedAt: new Date() },
      });

    await db.insert(adminAuditLogs).values({
      adminUserId: req.authUser!.id,
      action: 'commission:update',
      targetType: 'platform_settings',
      targetId: 'commission_rate_percent',
      metadata: { ratePercent: parsed },
    });

    res.json({ updated: true, commissionRatePercent: parsed });
  } catch (err) {
    handleDbError(res, err, 'Failed to update commission rate.');
  }
});

app.post('/api/admin/categories', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { nameEn, nameHa, descriptionEn, descriptionHa, iconName } = req.body as {
      nameEn?: string;
      nameHa?: string;
      descriptionEn?: string;
      descriptionHa?: string;
      iconName?: string;
    };
    if (!nameEn?.trim() || !nameHa?.trim()) {
      res.status(400).json({ error: 'English and Hausa category names are required.' });
      return;
    }
    const [created] = await db
      .insert(categories)
      .values({
        slug: slugify(nameEn),
        nameEn: nameEn.trim(),
        nameHa: nameHa.trim(),
        descriptionEn: descriptionEn?.trim() || nameEn.trim(),
        descriptionHa: descriptionHa?.trim() || nameHa.trim(),
        iconName: iconName || 'Briefcase',
        displayOrder: 99,
      })
      .returning();

    await db.insert(adminAuditLogs).values({
      adminUserId: req.authUser!.id,
      action: 'category:create',
      targetType: 'category',
      targetId: created.id,
      metadata: { nameEn },
    });

    res.status(201).json({ category: created });
  } catch (err) {
    handleDbError(res, err, 'Failed to create category.');
  }
});

app.patch('/api/admin/categories/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params.id);
    const { isActive, nameEn, nameHa } = req.body as {
      isActive?: boolean;
      nameEn?: string;
      nameHa?: string;
    };
    const updates: Partial<typeof categories.$inferInsert> = {};
    if (typeof isActive === 'boolean') updates.isActive = isActive;
    if (nameEn?.trim()) updates.nameEn = nameEn.trim();
    if (nameHa?.trim()) updates.nameHa = nameHa.trim();

    await db.update(categories).set(updates).where(eq(categories.id, id));
    await db.insert(adminAuditLogs).values({
      adminUserId: req.authUser!.id,
      action: 'category:update',
      targetType: 'category',
      targetId: id,
      metadata: updates,
    });
    res.json({ updated: true });
  } catch (err) {
    handleDbError(res, err, 'Failed to update category.');
  }
});

app.post('/api/admin/subcategories', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { categoryId, nameEn, nameHa, requiresLicense } = req.body as {
      categoryId?: string;
      nameEn?: string;
      nameHa?: string;
      requiresLicense?: boolean;
    };
    if (!categoryId || !nameEn?.trim() || !nameHa?.trim()) {
      res.status(400).json({ error: 'Category ID, English name, and Hausa name are required.' });
      return;
    }
    const [created] = await db
      .insert(subcategories)
      .values({
        categoryId,
        slug: slugify(nameEn),
        nameEn: nameEn.trim(),
        nameHa: nameHa.trim(),
        requiresLicense: Boolean(requiresLicense),
      })
      .returning();
    res.status(201).json({ subcategory: created });
  } catch (err) {
    handleDbError(res, err, 'Failed to create subcategory.');
  }
});

app.patch('/api/admin/plans/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params.id);
    const { priceMonthlyNgn, maxPortfolioImages, maxTeamMembers } = req.body as {
      priceMonthlyNgn?: number;
      maxPortfolioImages?: number;
      maxTeamMembers?: number;
    };
    const updates: Partial<typeof subscriptionPlans.$inferInsert> = { updatedAt: new Date() };
    if (priceMonthlyNgn !== undefined) updates.priceMonthlyNgn = Math.max(0, Number(priceMonthlyNgn));
    if (maxPortfolioImages !== undefined) updates.maxPortfolioImages = Math.max(1, Number(maxPortfolioImages));
    if (maxTeamMembers !== undefined) updates.maxTeamMembers = Math.max(1, Number(maxTeamMembers));

    await db.update(subscriptionPlans).set(updates).where(eq(subscriptionPlans.id, id));
    await db.insert(adminAuditLogs).values({
      adminUserId: req.authUser!.id,
      action: 'plan:update',
      targetType: 'subscription_plan',
      targetId: id,
      metadata: updates,
    });
    res.json({ updated: true });
  } catch (err) {
    handleDbError(res, err, 'Failed to update subscription plan.');
  }
});

app.patch('/api/admin/disputes/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params.id);
    const { status, resolutionNotes } = req.body as { status?: string; resolutionNotes?: string };
    await db
      .update(disputes)
      .set({
        status: status || 'resolved',
        resolutionNotes: resolutionNotes?.trim() || 'Reviewed by AikiConnect Dispute Desk.',
        resolvedByUserId: req.authUser!.id,
        resolvedAt: new Date(),
      })
      .where(eq(disputes.id, id));

    await db.insert(adminAuditLogs).values({
      adminUserId: req.authUser!.id,
      action: 'dispute:resolve',
      targetType: 'dispute',
      targetId: id,
      metadata: { status, resolutionNotes },
    });
    res.json({ updated: true });
  } catch (err) {
    handleDbError(res, err, 'Failed to resolve dispute.');
  }
});

app.patch('/api/admin/reviews/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params.id);
    const { moderationStatus } = req.body as { moderationStatus?: string };
    await db
      .update(reviews)
      .set({ moderationStatus: moderationStatus === 'hidden' ? 'hidden' : 'published' })
      .where(eq(reviews.id, id));
    await db.insert(adminAuditLogs).values({
      adminUserId: req.authUser!.id,
      action: 'review:moderate',
      targetType: 'review',
      targetId: id,
      metadata: { moderationStatus },
    });
    res.json({ updated: true });
  } catch (err) {
    handleDbError(res, err, 'Failed to moderate review.');
  }
});

app.patch('/api/admin/users/:id/status', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params.id);
    const { isActive } = req.body as { isActive?: boolean };
    await db
      .update(users)
      .set({ isActive: Boolean(isActive), updatedAt: new Date() })
      .where(eq(users.id, id));
    await db.insert(adminAuditLogs).values({
      adminUserId: req.authUser!.id,
      action: 'user:status_change',
      targetType: 'user',
      targetId: id,
      metadata: { isActive },
    });
    res.json({ updated: true });
  } catch (err) {
    handleDbError(res, err, 'Failed to update user status.');
  }
});

app.post('/api/admin/notifications/broadcast', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { title, body, targetRole } = req.body as {
      title?: string;
      body?: string;
      targetRole?: 'all' | 'customer' | 'provider';
    };
    if (!title?.trim() || !body?.trim()) {
      res.status(400).json({ error: 'Notification title and message are required.' });
      return;
    }

    const recipients =
      targetRole && targetRole !== 'all'
        ? await db.select({ id: users.id }).from(users).where(eq(users.role, targetRole))
        : await db.select({ id: users.id }).from(users);

    for (const r of recipients) {
      await db.insert(notifications).values({
        userId: r.id,
        type: 'system',
        title: title.trim(),
        body: body.trim(),
        linkPath: '/dashboard',
      });
      broadcastToUser(r.id, 'notification:new', { title: title.trim() });
    }

    await db.insert(adminAuditLogs).values({
      adminUserId: req.authUser!.id,
      action: 'notification:broadcast',
      targetType: 'users',
      targetId: targetRole || 'all',
      metadata: { recipientCount: recipients.length, title },
    });

    res.json({ sentCount: recipients.length });
  } catch (err) {
    handleDbError(res, err, 'Failed to send broadcast notification.');
  }
});

// ---------------------------------------------------------------------------
// Server Startup (Vite Middleware in Dev / Static Dist in Prod)
// ---------------------------------------------------------------------------
async function startServer() {
  const server = http.createServer(app);
  setupWebSocketServer(server);

  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // Vite 8's default /@vite/client opens an HMR WebSocket to port 24678 even when
    // hmr: false is configured, throwing "WebSocket closed without opened." behind the
    // single-port preview proxy. Serve a zero-WebSocket shim with all required exports.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`const sheetsMap = new Map();

export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}

export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    if (style.parentNode) style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}

export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}

export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}

export class ErrorOverlay {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env['PORT']) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`AikiConnect server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
