import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  bookings,
  commissionTransactions,
  notifications,
  payments,
  providerProfiles,
  subscriptionPlans,
  subscriptions,
} from '../db/schema.ts';
import { getPlatformCommissionRate } from '../db/seed.ts';
import type { NigerianBankOption } from '../types.ts';

export type PaymentGateway = 'paystack' | 'flutterwave';

export const NIGERIAN_BANKS: NigerianBankOption[] = [
  { code: '044', name: 'Access Bank' },
  { code: '011', name: 'First Bank of Nigeria' },
  { code: '058', name: 'GTBank (Guaranty Trust Bank)' },
  { code: '033', name: 'United Bank for Africa (UBA)' },
  { code: '057', name: 'Zenith Bank' },
  { code: '070', name: 'Fidelity Bank' },
  { code: '214', name: 'First City Monument Bank (FCMB)' },
  { code: '232', name: 'Sterling Bank' },
  { code: '032', name: 'Union Bank of Nigeria' },
  { code: '221', name: 'Stanbic IBTC Bank' },
  { code: '035', name: 'Wema Bank' },
  { code: '301', name: 'Jaiz Bank' },
  { code: '302', name: 'TAJBank' },
  { code: '50211', name: 'Kuda Bank' },
  { code: '999992', name: 'OPay Digital Services (OPay)' },
  { code: '999991', name: 'PalmPay' },
  { code: '50515', name: 'Moniepoint Microfinance Bank' },
];

export function findBankNameByCode(code: string): string | null {
  return NIGERIAN_BANKS.find((b) => b.code === code)?.name ?? null;
}

export function isValidNuban(accountNumber: string): boolean {
  return /^\d{10}$/.test(accountNumber.trim());
}

export function maskAccountNumber(accountNumber: string | null | undefined): string {
  if (!accountNumber || accountNumber.length < 4) return '';
  return `••••${accountNumber.slice(-4)}`;
}

export function getConfiguredGateways(): {
  paystackConfigured: boolean;
  flutterwaveConfigured: boolean;
} {
  return {
    paystackConfigured: Boolean(process.env['PAYSTACK_SECRET_KEY']?.trim()),
    flutterwaveConfigured: Boolean(process.env['FLUTTERWAVE_SECRET_KEY']?.trim()),
  };
}

export async function resolveNigerianBankAccount(
  bankCode: string,
  accountNumber: string,
): Promise<{
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string | null;
  liveVerified: boolean;
}> {
  const cleanNumber = accountNumber.trim();
  const bankName = findBankNameByCode(bankCode);
  if (!bankName) {
    throw new Error('Selected Nigerian bank is not supported.');
  }
  if (!isValidNuban(cleanNumber)) {
    throw new Error('Account number must be exactly 10 digits (NUBAN).');
  }

  const secret = process.env['PAYSTACK_SECRET_KEY']?.trim();
  if (secret) {
    try {
      const resp = await fetch(
        `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(cleanNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
        { headers: { Authorization: `Bearer ${secret}` } },
      );
      const json = (await resp.json()) as {
        status?: boolean;
        message?: string;
        data?: { account_name?: string; account_number?: string };
      };
      if (resp.ok && json.status && json.data?.account_name) {
        return {
          bankCode,
          bankName,
          accountNumber: cleanNumber,
          accountName: json.data.account_name,
          liveVerified: true,
        };
      }
      if (resp.status === 422 || resp.status === 400) {
        throw new Error(json.message || 'Could not verify this 10-digit account number at the bank.');
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('verify')) {
        throw err;
      }
      // Fallback to format-validated manual confirmation if Paystack resolve API is unreachable
    }
  }

  return {
    bankCode,
    bankName,
    accountNumber: cleanNumber,
    accountName: null,
    liveVerified: false,
  };
}

export async function provisionProviderPayoutGateway(params: {
  businessName: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  percentageCharge: number;
}): Promise<{ subaccountCode: string | null; recipientCode: string | null }> {
  const secret = process.env['PAYSTACK_SECRET_KEY']?.trim();
  if (!secret) {
    return { subaccountCode: null, recipientCode: null };
  }

  let subaccountCode: string | null = null;
  let recipientCode: string | null = null;

  try {
    const subResp = await fetch('https://api.paystack.co/subaccount', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        business_name: params.businessName,
        settlement_bank: params.bankCode,
        account_number: params.accountNumber,
        percentage_charge: params.percentageCharge,
      }),
    });
    const subJson = (await subResp.json()) as {
      status?: boolean;
      data?: { subaccount_code?: string };
    };
    if (subResp.ok && subJson.status && subJson.data?.subaccount_code) {
      subaccountCode = subJson.data.subaccount_code;
    }
  } catch {
    // Non-fatal: bank details are still saved locally and transfer recipient can still be attempted
  }

  try {
    const recResp = await fetch('https://api.paystack.co/transferrecipient', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'nuban',
        name: params.accountName,
        account_number: params.accountNumber,
        bank_code: params.bankCode,
        currency: 'NGN',
      }),
    });
    const recJson = (await recResp.json()) as {
      status?: boolean;
      data?: { recipient_code?: string };
    };
    if (recResp.ok && recJson.status && recJson.data?.recipient_code) {
      recipientCode = recJson.data.recipient_code;
    }
  } catch {
    // Non-fatal
  }

  return { subaccountCode, recipientCode };
}

export async function initializeGatewayTransaction(params: {
  gateway: PaymentGateway;
  email: string;
  amountNgn: number;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
  subaccountCode?: string | null;
}): Promise<{ authorizationUrl: string; reference: string }> {
  if (params.gateway === 'paystack') {
    const secret = process.env['PAYSTACK_SECRET_KEY']?.trim();
    if (!secret) {
      throw new Error('PAYSTACK_NOT_CONFIGURED');
    }
    const payload: Record<string, unknown> = {
      email: params.email,
      amount: Math.round(params.amountNgn * 100), // Kobo
      currency: 'NGN',
      reference: params.reference,
      callback_url: params.callbackUrl,
      metadata: params.metadata,
    };
    if (params.subaccountCode) {
      payload['subaccount'] = params.subaccountCode;
      payload['bearer'] = 'account';
    }

    const resp = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const json = (await resp.json()) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string; reference?: string };
    };
    if (!resp.ok || !json.status || !json.data?.authorization_url) {
      throw new Error(json.message || 'Paystack initialization failed');
    }
    return {
      authorizationUrl: json.data.authorization_url,
      reference: json.data.reference || params.reference,
    };
  }

  const flwSecret = process.env['FLUTTERWAVE_SECRET_KEY']?.trim();
  if (!flwSecret) {
    throw new Error('FLUTTERWAVE_NOT_CONFIGURED');
  }
  const resp = await fetch('https://api.flutterwave.com/v3/payments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${flwSecret}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      tx_ref: params.reference,
      amount: params.amountNgn,
      currency: 'NGN',
      redirect_url: params.callbackUrl,
      customer: { email: params.email },
      meta: params.metadata,
      customizations: {
        title: 'AikiConnect Nigeria',
        description: 'Service Booking & Subscription Payment',
      },
    }),
  });
  const json = (await resp.json()) as {
    status?: string;
    message?: string;
    data?: { link?: string };
  };
  if (!resp.ok || json.status !== 'success' || !json.data?.link) {
    throw new Error(json.message || 'Flutterwave initialization failed');
  }
  return {
    authorizationUrl: json.data.link,
    reference: params.reference,
  };
}

export async function verifyGatewayTransaction(
  gateway: PaymentGateway,
  reference: string,
  expectedAmountNgn: number,
  transactionId?: string,
): Promise<{ verified: boolean; gatewayPayload: Record<string, unknown> }> {
  if (gateway === 'paystack') {
    const secret = process.env['PAYSTACK_SECRET_KEY']?.trim();
    if (!secret) throw new Error('PAYSTACK_NOT_CONFIGURED');
    const resp = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${secret}` } },
    );
    const json = (await resp.json()) as {
      status?: boolean;
      data?: { status?: string; amount?: number; currency?: string };
    };
    const verified =
      Boolean(json.status) &&
      json.data?.status === 'success' &&
      json.data?.currency === 'NGN' &&
      Number(json.data?.amount) >= Math.round(expectedAmountNgn * 100);
    return { verified, gatewayPayload: (json.data as Record<string, unknown>) || {} };
  }

  const flwSecret = process.env['FLUTTERWAVE_SECRET_KEY']?.trim();
  if (!flwSecret) throw new Error('FLUTTERWAVE_NOT_CONFIGURED');
  const lookupId = transactionId || reference;
  const url = transactionId
    ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(lookupId)}/verify`
    : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${flwSecret}` },
  });
  const json = (await resp.json()) as {
    status?: string;
    data?: { status?: string; amount?: number; currency?: string };
  };
  const verified =
    json.status === 'success' &&
    json.data?.status === 'successful' &&
    json.data?.currency === 'NGN' &&
    Number(json.data?.amount) >= expectedAmountNgn;
  return { verified, gatewayPayload: (json.data as Record<string, unknown>) || {} };
}

export function verifyPaystackWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
  const secret = process.env['PAYSTACK_SECRET_KEY']?.trim();
  if (!secret || !signatureHeader) return false;
  const computed = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
  const a = Buffer.from(computed);
  const b = Buffer.from(signatureHeader);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyFlutterwaveWebhookHash(verifHashHeader: string | undefined): boolean {
  const expected = process.env['FLUTTERWAVE_WEBHOOK_HASH']?.trim();
  if (!expected || !verifHashHeader) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(verifHashHeader);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function finalizeVerifiedPayment(
  paymentId: string,
  gatewayPayload: Record<string, unknown>,
): Promise<void> {
  const [payment] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
  if (!payment || payment.status === 'verified') return;

  await db
    .update(payments)
    .set({
      status: 'verified',
      gatewayResponse: gatewayPayload,
      verifiedAt: new Date(),
    })
    .where(eq(payments.id, payment.id));

  if (payment.purpose === 'booking' && payment.bookingId) {
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, payment.bookingId))
      .limit(1);

    if (booking) {
      await db
        .update(bookings)
        .set({
          paymentStatus: 'paid',
          status: booking.status === 'Accepted' ? 'Confirmed' : booking.status,
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, booking.id));

      const ratePercent = await getPlatformCommissionRate();
      const gross = booking.agreedAmountNgn;
      const commissionAmount = Math.round((gross * ratePercent) / 100);
      const netAmount = Math.max(0, gross - commissionAmount);

      const [prov] = await db
        .select()
        .from(providerProfiles)
        .where(eq(providerProfiles.id, booking.providerId))
        .limit(1);

      const hasBank = Boolean(prov?.payoutBankCode && prov?.payoutAccountNumber);
      const destinationLabel = hasBank
        ? `${prov!.payoutBankName || 'Bank'} · ${maskAccountNumber(prov!.payoutAccountNumber)}`
        : null;

      let payoutStatus: 'split_settled' | 'transferred' | 'queued' | 'pending_bank' = 'pending_bank';
      let payoutReference: string | null = null;

      const hadSubaccountSplit = Boolean(gatewayPayload['subaccount']);
      if (hadSubaccountSplit && hasBank) {
        payoutStatus = 'split_settled';
        payoutReference = String(gatewayPayload['reference'] || payment.reference);
      } else if (hasBank && netAmount > 0) {
        payoutStatus = 'queued';
        if (payment.provider === 'paystack' && prov?.paystackRecipientCode) {
          const secret = process.env['PAYSTACK_SECRET_KEY']?.trim();
          if (secret) {
            try {
              const trRef = `PAYOUT-${booking.bookingCode}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
              const trResp = await fetch('https://api.paystack.co/transfer', {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${secret}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  source: 'balance',
                  amount: Math.round(netAmount * 100),
                  recipient: prov.paystackRecipientCode,
                  reference: trRef,
                  reason: `AikiConnect Worker Payout for ${booking.bookingCode}`,
                }),
              });
              const trJson = (await trResp.json()) as {
                status?: boolean;
                data?: { transfer_code?: string; reference?: string };
              };
              if (trResp.ok && trJson.status) {
                payoutStatus = 'transferred';
                payoutReference = trJson.data?.transfer_code || trRef;
              }
            } catch {
              payoutStatus = 'queued';
            }
          }
        } else if (payment.provider === 'flutterwave') {
          const flwSecret = process.env['FLUTTERWAVE_SECRET_KEY']?.trim();
          if (flwSecret && prov?.payoutBankCode && prov?.payoutAccountNumber) {
            try {
              const trRef = `FLW-PAYOUT-${booking.bookingCode}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
              const trResp = await fetch('https://api.flutterwave.com/v3/transfers', {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${flwSecret}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  account_bank: prov.payoutBankCode,
                  account_number: prov.payoutAccountNumber,
                  amount: netAmount,
                  currency: 'NGN',
                  narration: `AikiConnect Payout ${booking.bookingCode}`,
                  reference: trRef,
                }),
              });
              const trJson = (await trResp.json()) as {
                status?: string;
                data?: { id?: number | string; reference?: string };
              };
              if (trResp.ok && trJson.status === 'success') {
                payoutStatus = 'transferred';
                payoutReference = trJson.data?.reference || trRef;
              }
            } catch {
              payoutStatus = 'queued';
            }
          }
        }
      }

      // Prevent duplicate commission records via unique bookingId + onConflictDoNothing
      await db
        .insert(commissionTransactions)
        .values({
          bookingId: booking.id,
          paymentId: payment.id,
          providerId: booking.providerId,
          grossAmountNgn: gross,
          commissionRatePercent: ratePercent.toFixed(2),
          commissionAmountNgn: commissionAmount,
          providerNetAmountNgn: netAmount,
          status: payoutStatus === 'split_settled' || payoutStatus === 'transferred' ? 'settled' : 'recorded',
          payoutStatus,
          payoutReference,
          payoutDestinationLabel: destinationLabel,
        })
        .onConflictDoNothing({ target: commissionTransactions.bookingId });

      if (prov) {
        const payoutNote =
          payoutStatus === 'split_settled' || payoutStatus === 'transferred'
            ? `₦${netAmount.toLocaleString('en-NG')} has been sent automatically to ${destinationLabel}.`
            : payoutStatus === 'queued'
            ? `₦${netAmount.toLocaleString('en-NG')} payout queued for ${destinationLabel}.`
            : `Add your Nigerian bank account number in Company & Earnings to receive ₦${netAmount.toLocaleString('en-NG')}.`;

        await db.insert(notifications).values({
          userId: prov.userId,
          type: 'payment',
          title: 'Booking Payment Confirmed',
          body: `₦${gross.toLocaleString('en-NG')} verified for ${booking.bookingCode}. ${payoutNote}`,
          linkPath: '/dashboard',
        });
      }
    }
  } else if (payment.purpose === 'subscription' && payment.subscriptionId) {
    const [sub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, payment.subscriptionId))
      .limit(1);

    if (sub) {
      await db
        .update(subscriptions)
        .set({ status: 'active' })
        .where(eq(subscriptions.id, sub.id));

      const [plan] = await db
        .select()
        .from(subscriptionPlans)
        .where(eq(subscriptionPlans.id, sub.planId))
        .limit(1);

      if (plan) {
        await db
          .update(providerProfiles)
          .set({ subscriptionTier: plan.code, updatedAt: new Date() })
          .where(eq(providerProfiles.id, sub.providerId));
      }
    }
  }
}
