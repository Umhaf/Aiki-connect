import React, { useState } from 'react';
import { Check, ShieldCheck, ArrowRight } from 'lucide-react';
import { formatNgn, type Lang } from '../data/translations.ts';
import type { AppView, Category, SubscriptionPlan } from '../types.ts';

interface InfoPagesProps {
  view: AppView;
  lang: Lang;
  plans: SubscriptionPlan[];
  categories: Category[];
  onNavigate: (view: AppView) => void;
  onSelectPlan?: (planCode: string) => void;
}

export const InfoPages: React.FC<InfoPagesProps> = ({
  view,
  lang,
  plans,
  onNavigate,
  onSelectPlan,
}) => {
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [contactForm, setContactForm] = useState({ name: '', email: '', message: '' });

  if (view === 'pricing') {
    return (
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-10">
          <p className="text-sm font-semibold text-[#F28C28] mb-2">
            {lang === 'ha' ? 'Tsare-tsaren Kwararru' : 'Subscription & Commission Model'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#102B50] tracking-tight">
            {lang === 'ha' ? 'Farashi mai sauki ga kwararru da kamfanoni' : 'Transparent Naira plans built for growing artisans and firms.'}
          </h1>
          <p className="mt-3 text-slate-600">
            Customers browse, request quotes, and book free of charge. Providers choose Free, Pro, or Business tiers, with verified completed bookings subject to standard platform commission.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {plans.map((plan) => {
            const isPro = plan.code === 'pro';
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-xl border p-6 ${
                  isPro ? 'border-[#102B50] bg-[#F1F4F8]' : 'border-slate-200 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-bold text-[#102B50]">
                      {lang === 'ha' ? plan.nameHa : plan.nameEn}
                    </h2>
                    <span className="text-xs font-medium text-slate-500">{plan.visibilityBoost}</span>
                  </div>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="font-mono-tabular text-3xl font-bold text-[#102B50]">
                      {formatNgn(plan.priceMonthlyNgn)}
                    </span>
                    <span className="text-sm text-slate-500">/month</span>
                  </div>
                  <p className="mt-2 text-xs text-slate-600">
                    Up to {plan.maxPortfolioImages} portfolio projects · {plan.maxTeamMembers} team seat(s)
                  </p>
                  <ul className="mt-6 space-y-3 border-t border-slate-200 pt-5 text-sm text-slate-700">
                    {(plan.featuresJson || []).map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <Check className="h-4 w-4 shrink-0 text-[#F28C28] mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => (onSelectPlan ? onSelectPlan(plan.code) : onNavigate('dashboard'))}
                  className={`mt-8 w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
                    isPro
                      ? 'bg-[#F28C28] text-white hover:bg-[#d97719]'
                      : 'bg-[#102B50] text-white hover:bg-[#193d70]'
                  }`}
                >
                  {plan.priceMonthlyNgn === 0 ? 'Start Free Plan' : `Choose ${plan.nameEn}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  if (view === 'how-it-works') {
    const steps = [
      {
        num: '01.',
        title: 'Describe Your Job & Location',
        desc: 'Select from 9 core service categories and 45 specialties across Kano Municipal, Nassarawa, Tarauni, Fagge, Gwale, Dala, Kumbotso, Ungogo, or anywhere in Nigeria. Private street addresses stay hidden.',
      },
      {
        num: '02.',
        title: 'Compare Transparent Quotations',
        desc: 'Verified providers review your project scope and submit itemized Naira quotes with estimated delivery timelines.',
      },
      {
        num: '03.',
        title: 'Verify Credentials & Book Safely',
        desc: 'Inspect verification levels (Phone, NIN Identity, Business CAC, or COREN/ARCON/ICAN licenses for regulated professions) before accepting a quote.',
      },
      {
        num: '04.',
        title: 'Chat, Pay via Paystack/Flutterwave & Review',
        desc: 'Coordinate in real-time chat, settle verified payments directly through licensed Nigerian payment gateways, confirm completion, and leave an authentic review.',
      },
    ];
    return (
      <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#102B50]">
          How AikiConnect Works
        </h1>
        <p className="mt-3 text-slate-600 max-w-2xl">
          From posting a request in Kano to verified completion and transparent Naira settlement.
        </p>
        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {steps.map((s) => (
            <div key={s.num} className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="font-mono-tabular text-sm font-semibold text-[#F28C28]">{s.num}</div>
              <h2 className="mt-2 font-display text-xl font-bold text-[#102B50]">{s.title}</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
        <div className="mt-8">
          <button
            type="button"
            onClick={() => onNavigate('post-job')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F28C28] px-5 py-3 text-sm font-semibold text-white hover:bg-[#d97719]"
          >
            Post a Job Request
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>
    );
  }

  if (view === 'about') {
    return (
      <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-6">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#102B50]">
          About AikiConnect
        </h1>
        <p className="text-lg text-slate-700 leading-relaxed">
          AikiConnect is built in Kano State to give Nigerian households, institutions, and businesses a dependable way to discover verified skilled workers, artisans, technicians, and licensed professionals.
        </p>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 pt-4">
          <div className="rounded-xl border border-slate-200 bg-[#F1F4F8] p-6">
            <ShieldCheck className="h-6 w-6 text-[#F28C28] mb-3" />
            <h2 className="font-display text-lg font-bold text-[#102B50]">Verification-First Directory</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Regulated professions such as Architecture, Civil Engineering, Structural Engineering, and Accounting require verified ARCON, COREN, or ICAN credentials before carrying licensed designations.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-[#F1F4F8] p-6">
            <h2 className="font-display text-lg font-bold text-[#102B50]">Bilingual Access (English & Hausa)</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Every service category, booking status, and workflow supports both English and Hausa so artisans and clients across Northern Nigeria work comfortably in their preferred language.
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (view === 'contact') {
    return (
      <section className="mx-auto max-w-2xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="font-display text-3xl font-bold text-[#102B50]">Contact AikiConnect Kano Desk</h1>
        <p className="mt-2 text-sm text-slate-600">
          Office: Ahmadu Bello Way, Nassarawa GRA, Kano State, Nigeria · support@aikiconnect.ng
        </p>
        {contactSubmitted ? (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-sm text-emerald-900">
            Thank you, {contactForm.name}. Your inquiry has been logged with our Kano support desk.
          </div>
        ) : (
          <form
            className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white p-6"
            onSubmit={(e) => {
              e.preventDefault();
              setContactSubmitted(true);
            }}
          >
            <div>
              <label className="block text-sm font-medium text-[#102B50] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={contactForm.name}
                onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102B50] mb-1">Email Address</label>
              <input
                type="email"
                required
                value={contactForm.email}
                onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#102B50] mb-1">Message</label>
              <textarea
                rows={4}
                required
                value={contactForm.message}
                onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#102B50] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#193d70]"
            >
              Send Message
            </button>
          </form>
        )}
      </section>
    );
  }

  if (view === 'help') {
    const faqs = [
      {
        q: 'How are professionals verified in Kano State?',
        a: 'Providers pass progressive verification tiers: Phone OTP Verification, National Identity (NIN) Verification, Business Registration (CAC), and Professional Credentials (COREN, ARCON, ICAN) reviewed by AikiConnect administrators.',
      },
      {
        q: 'Are residential street addresses visible to the public?',
        a: 'No. Only State, Local Government Area (LGA), and neighborhood are displayed publicly. Exact site directions are shared privately inside accepted bookings.',
      },
      {
        q: 'How are payments and commissions processed?',
        a: 'All Naira payments are processed through licensed payment providers (Paystack and Flutterwave) with server-side webhook verification. Standard platform commission is calculated transparently on verified completed jobs.',
      },
    ];
    return (
      <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="font-display text-3xl font-bold text-[#102B50]">Help Center</h1>
        <div className="mt-8 space-y-4">
          {faqs.map((f) => (
            <div key={f.q} className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-lg font-bold text-[#102B50]">{f.q}</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{f.a}</p>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (view === 'privacy') {
    return (
      <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-4">
        <h1 className="font-display text-3xl font-bold text-[#102B50]">Privacy Policy (NDPR Compliant)</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          AikiConnect processes personal and business information in accordance with the Nigeria Data Protection Act (NDPA) and NDPR guidelines. Residential street addresses, identity document references (NIN/CAC), and payment tokens are encrypted in transit and never exposed on public provider listings.
        </p>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-4">
      <h1 className="font-display text-3xl font-bold text-[#102B50]">Terms and Conditions</h1>
      <p className="text-sm text-slate-600 leading-relaxed">
        Service providers operating in regulated professions (architecture, structural and civil engineering, accounting, and tax advisory) must maintain valid Nigerian regulatory registration (ARCON, COREN, ICAN) and truthfully represent their verification tier. Payments are processed directly via licensed Nigerian gateways (Paystack and Flutterwave) and verified server-side.
      </p>
    </section>
  );
};
