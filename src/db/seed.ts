import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminRoles,
  bookings,
  categories,
  conversationParticipants,
  conversations,
  customerProfiles,
  jobRequests,
  messages,
  notifications,
  platformSettings,
  providerPortfolio,
  providerProfiles,
  providerServices,
  providerSkills,
  quotes,
  reviews,
  subcategories,
  subscriptionPlans,
  subscriptions,
  users,
  verifications,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

const SEED_CATEGORIES = [
  {
    slug: 'construction-architecture',
    nameEn: 'Construction & Architecture',
    nameHa: 'Gine-gine da Zane',
    descriptionEn: 'Architects, civil engineers, quantity surveyors, masons, and site supervisors.',
    descriptionHa: 'Masu zane-zanen gine-gine, injiniyoyi, da magina.',
    iconName: 'Building2',
    imageUrl: '/src/assets/images/category_construction_1796932344091.jpg',
    displayOrder: 1,
    subs: [
      { slug: 'architect', nameEn: 'Architect', nameHa: 'Mai Zanen Gida (Architect)', requiresLicense: true },
      { slug: 'civil-engineer', nameEn: 'Civil Engineer', nameHa: 'Injiniyan Gine-gine', requiresLicense: true },
      { slug: 'structural-engineer', nameEn: 'Structural Engineer', nameHa: 'Injiniyan Tsarin Gini', requiresLicense: true },
      { slug: 'quantity-surveyor', nameEn: 'Quantity Surveyor', nameHa: 'Mai Kididdigar Kudin Gini', requiresLicense: true },
      { slug: 'building-contractor', nameEn: 'Building Contractor', nameHa: 'Dan Kwangilar Gini', requiresLicense: false },
      { slug: 'interior-designer', nameEn: 'Interior Designer', nameHa: 'Mai Gyaran Cikin Gida', requiresLicense: false },
      { slug: 'mason', nameEn: 'Mason', nameHa: 'Magini', requiresLicense: false },
      { slug: 'site-supervisor', nameEn: 'Site Supervisor', nameHa: 'Mai Kula da Aikin Gini', requiresLicense: false },
    ],
  },
  {
    slug: 'electrical-plumbing',
    nameEn: 'Electrical & Plumbing',
    nameHa: 'Wutar Lantarki da Famfo',
    descriptionEn: 'Certified electricians, solar & inverter technicians, plumbers, and electrical engineers.',
    descriptionHa: 'Masu gyaran wuta, solar, inverter, da famfo.',
    iconName: 'Zap',
    imageUrl: '/src/assets/images/category_electrical_solar_1796932344512.jpg',
    displayOrder: 2,
    subs: [
      { slug: 'electrician', nameEn: 'Electrician', nameHa: 'Mai Wutar Lantarki', requiresLicense: false },
      { slug: 'plumber', nameEn: 'Plumber', nameHa: 'Mai Gyaran Famfo', requiresLicense: false },
      { slug: 'solar-technician', nameEn: 'Solar Technician', nameHa: 'Mai Kafa Solar', requiresLicense: false },
      { slug: 'inverter-technician', nameEn: 'Inverter Technician', nameHa: 'Mai Gyaran Inverter', requiresLicense: false },
      { slug: 'electrical-engineer', nameEn: 'Electrical Engineer', nameHa: 'Injiniyan Wuta', requiresLicense: true },
    ],
  },
  {
    slug: 'carpentry-welding',
    nameEn: 'Carpentry & Welding',
    nameHa: 'Kafinta da Walda',
    descriptionEn: 'Custom furniture makers, interior woodworkers, structural welders, and metal fabricators.',
    descriptionHa: 'Masu aikin katako, kujeru, da karfe.',
    iconName: 'Hammer',
    imageUrl: '/src/assets/images/cover_carpentry_welding_1797450166046.jpg',
    displayOrder: 3,
    subs: [
      { slug: 'carpenter', nameEn: 'Carpenter', nameHa: 'Kafinta', requiresLicense: false },
      { slug: 'furniture-maker', nameEn: 'Furniture Maker', nameHa: 'Mai Kera Kujeru da Gado', requiresLicense: false },
      { slug: 'welder', nameEn: 'Welder', nameHa: 'Mai Walda', requiresLicense: false },
      { slug: 'metal-fabricator', nameEn: 'Metal Fabricator', nameHa: 'Mai Kera Kofa da Taga na Karfe', requiresLicense: false },
    ],
  },
  {
    slug: 'graphic-design-digital',
    nameEn: 'Graphic Design & Digital Services',
    nameHa: 'Zane da Ayyukan Fasaha',
    descriptionEn: 'Web and software developers, UI/UX designers, brand designers, and IT technicians.',
    descriptionHa: 'Masu gina manhajoji, shafukan yanar gizo, da gyaran kwamfuta.',
    iconName: 'Laptop',
    imageUrl: '/src/assets/images/category_digital_creative_1796932345037.jpg',
    displayOrder: 4,
    subs: [
      { slug: 'graphic-designer', nameEn: 'Graphic Designer', nameHa: 'Mai Zane-zane na Kwamfuta', requiresLicense: false },
      { slug: 'web-developer', nameEn: 'Web Developer', nameHa: 'Mai Gina Shafin Yanar Gizo', requiresLicense: false },
      { slug: 'ui-ux-designer', nameEn: 'UI/UX Designer', nameHa: 'Mai Tsara Manhaja', requiresLicense: false },
      { slug: 'digital-marketer', nameEn: 'Digital Marketer', nameHa: 'Mai Tallan Yanar Gizo', requiresLicense: false },
      { slug: 'software-developer', nameEn: 'Software Developer', nameHa: 'Mai Rubuta Manhaja', requiresLicense: false },
      { slug: 'computer-technician', nameEn: 'Computer Technician', nameHa: 'Mai Gyaran Kwamfuta', requiresLicense: false },
    ],
  },
  {
    slug: 'fashion-tailoring',
    nameEn: 'Fashion & Tailoring',
    nameHa: 'Dinki da Kwalliya',
    descriptionEn: 'Bespoke tailors, embroidery specialists, contemporary fashion designers, and ateliers.',
    descriptionHa: 'Teloli, masu aikin surfani, da masu tsara sutura.',
    iconName: 'Scissors',
    imageUrl: '/src/assets/images/category_fashion_tailoring_1796932344740.jpg',
    displayOrder: 5,
    subs: [
      { slug: 'fashion-designer', nameEn: 'Fashion Designer', nameHa: 'Mai Tsara Sutura', requiresLicense: false },
      { slug: 'tailor', nameEn: 'Tailor', nameHa: 'Tela', requiresLicense: false },
      { slug: 'embroidery-specialist', nameEn: 'Embroidery Specialist', nameHa: 'Mai Aikin Surfani da Babbar Riga', requiresLicense: false },
      { slug: 'clothing-manufacturer', nameEn: 'Clothing Manufacturer', nameHa: 'Kamfanin Dinki', requiresLicense: false },
    ],
  },
  {
    slug: 'mechanics-automotive',
    nameEn: 'Mechanics & Automotive',
    nameHa: 'Gyaran Mota',
    descriptionEn: 'Auto mechanics, vehicle diagnostic technicians, auto electricians, and spray painters.',
    descriptionHa: 'Makanikai, masu gwajin mota da na’ura, da masu fenti.',
    iconName: 'Wrench',
    imageUrl: '/src/assets/images/cover_automotive_mechanic_1797450164524.jpg',
    displayOrder: 6,
    subs: [
      { slug: 'mechanic', nameEn: 'Mechanic', nameHa: 'Makaniki', requiresLicense: false },
      { slug: 'auto-electrician', nameEn: 'Auto Electrician', nameHa: 'Mai Wutar Mota', requiresLicense: false },
      { slug: 'car-painter', nameEn: 'Car Painter', nameHa: 'Mai Fentin Mota', requiresLicense: false },
      { slug: 'vehicle-diagnostic-technician', nameEn: 'Vehicle Diagnostic Technician', nameHa: 'Mai Gwajin Mota da Kwamfuta', requiresLicense: false },
    ],
  },
  {
    slug: 'cleaning-home-services',
    nameEn: 'Cleaning & Home Services',
    nameHa: 'Tsafta da Ayyukan Gida',
    descriptionEn: 'Home and office cleaning crews, pest control specialists, laundry, and housekeeping.',
    descriptionHa: 'Masu tsaftace gida da ofis, feshin kwari, da wanki.',
    iconName: 'Sparkles',
    imageUrl: '/src/assets/images/cover_cleaning_home_1797450165775.jpg',
    displayOrder: 7,
    subs: [
      { slug: 'house-cleaner', nameEn: 'House Cleaner', nameHa: 'Mai Tsaftace Gida', requiresLicense: false },
      { slug: 'office-cleaner', nameEn: 'Office Cleaner', nameHa: 'Mai Tsaftace Ofis', requiresLicense: false },
      { slug: 'pest-control-specialist', nameEn: 'Pest Control Specialist', nameHa: 'Mai Feshin Kwari', requiresLicense: false },
      { slug: 'laundry-service', nameEn: 'Laundry Service', nameHa: 'Mai Wanki da Guga', requiresLicense: false },
      { slug: 'housekeeper', nameEn: 'Housekeeper', nameHa: 'Mai Kula da Gida', requiresLicense: false },
    ],
  },
  {
    slug: 'photography-videography',
    nameEn: 'Photography & Videography',
    nameHa: 'Hoto da Bidiyo',
    descriptionEn: 'Event photographers, commercial videographers, drone operators, and post-production editors.',
    descriptionHa: 'Masu daukar hoto, bidiyon biki, da gyaran bidiyo.',
    iconName: 'Camera',
    imageUrl: '/src/assets/images/cover_photo_video_1797450167718.jpg',
    displayOrder: 8,
    subs: [
      { slug: 'photographer', nameEn: 'Photographer', nameHa: 'Mai Daukar Hoto', requiresLicense: false },
      { slug: 'videographer', nameEn: 'Videographer', nameHa: 'Mai Daukar Bidiyo', requiresLicense: false },
      { slug: 'video-editor', nameEn: 'Video Editor', nameHa: 'Mai Gyaran Bidiyo', requiresLicense: false },
      { slug: 'event-photographer', nameEn: 'Event Photographer', nameHa: 'Mai Hoton Biki da Taro', requiresLicense: false },
    ],
  },
  {
    slug: 'accounting-business',
    nameEn: 'Accounting & Business Services',
    nameHa: 'Lissafi da Ayyukan Kasuwanci',
    descriptionEn: 'Chartered accountants, CAC registration consultants, tax advisors, and business strategists.',
    descriptionHa: 'Masu lissafin kudi, haraji, da rijistar kasuwanci (CAC).',
    iconName: 'Briefcase',
    imageUrl: '/src/assets/images/cover_accounting_business_1797450166616.jpg',
    displayOrder: 9,
    subs: [
      { slug: 'accountant', nameEn: 'Accountant', nameHa: 'Akawu (Accountant)', requiresLicense: true },
      { slug: 'bookkeeper', nameEn: 'Bookkeeper', nameHa: 'Mai Ajiyar Lissafi', requiresLicense: false },
      { slug: 'business-consultant', nameEn: 'Business Consultant', nameHa: 'Mai Bada Shawarar Kasuwanci', requiresLicense: false },
      { slug: 'tax-consultant', nameEn: 'Tax Consultant', nameHa: 'Mai Shawarar Haraji', requiresLicense: true },
      { slug: 'business-registration-consultant', nameEn: 'Business Registration Consultant', nameHa: 'Mai Rijistar Kamfani (CAC)', requiresLicense: false },
    ],
  },
];

const SEED_PROVIDER_COVERS: Record<string, { coverImageUrl: string; sampleTitle: string }> = {
  'arc-sadiq-dambatta-nassarawa': {
    coverImageUrl: '/src/assets/images/category_construction_1796932344091.jpg',
    sampleTitle: 'Bompai 4-Bedroom Courtyard Residence',
  },
  'ibrahim-kura-solar-tarauni': {
    coverImageUrl: '/src/assets/images/category_electrical_solar_1796932344512.jpg',
    sampleTitle: '10kVA Hybrid Solar Array — Zoo Road',
  },
  'zainab-garba-atelier-fagge': {
    coverImageUrl: '/src/assets/images/category_fashion_tailoring_1796932344740.jpg',
    sampleTitle: 'Hand-Finished Royal Indigo Babbar Riga',
  },
  'faruk-umar-digital-ungogo': {
    coverImageUrl: '/src/assets/images/category_digital_creative_1796932345037.jpg',
    sampleTitle: 'Kano Agro-Export B2B Web Platform',
  },
  'engr-amina-sani-gwale': {
    coverImageUrl: '/src/assets/images/hero_kano_professionals_1796932343689.jpg',
    sampleTitle: 'Structural Steel & Concrete Site Supervision',
  },
  'bashir-lawal-autoworks-dala': {
    coverImageUrl: '/src/assets/images/cover_automotive_mechanic_1797450164524.jpg',
    sampleTitle: 'OBD-II Engine & Hybrid Battery Diagnostics',
  },
  'kabiru-haruna-woodworks-kumbotso': {
    coverImageUrl: '/src/assets/images/cover_carpentry_welding_1797450166046.jpg',
    sampleTitle: 'Mahogany Kitchen Cabinetry & Steel Gate',
  },
  'halima-yusuf-cpa-kano-municipal': {
    coverImageUrl: '/src/assets/images/cover_accounting_business_1797450166616.jpg',
    sampleTitle: 'SME Audited Books & FIRS Tax Filing',
  },
  'yusuf-tijjani-visuals-nassarawa': {
    coverImageUrl: '/src/assets/images/cover_photo_video_1797450167718.jpg',
    sampleTitle: '4K Commercial & Wedding Cinema Production',
  },
  'sparklekano-facility-tarauni': {
    coverImageUrl: '/src/assets/images/cover_cleaning_home_1797450165775.jpg',
    sampleTitle: 'Post-Construction Deep Residential Cleaning',
  },
};

async function backfillCoverImages(): Promise<void> {
  for (const cat of SEED_CATEGORIES) {
    if (cat.imageUrl) {
      await db
        .update(categories)
        .set({ imageUrl: cat.imageUrl })
        .where(eq(categories.slug, cat.slug));
    }
  }
  const existingProviders = await db.select().from(providerProfiles);
  for (const prov of existingProviders) {
    const coverMeta = SEED_PROVIDER_COVERS[prov.slug];
    if (coverMeta && !prov.coverImageUrl) {
      await db
        .update(providerProfiles)
        .set({ coverImageUrl: coverMeta.coverImageUrl })
        .where(eq(providerProfiles.id, prov.id));

      const [{ value: portCount }] = await db
        .select({ value: count() })
        .from(providerPortfolio)
        .where(eq(providerPortfolio.providerId, prov.id));
      if (Number(portCount) === 0) {
        await db.insert(providerPortfolio).values({
          providerId: prov.id,
          title: coverMeta.sampleTitle,
          description: `Sample project work by ${prov.businessName} in ${prov.serviceLga}, ${prov.serviceState}.`,
          imageUrl: coverMeta.coverImageUrl,
          locationLabel: `${prov.serviceLga}, ${prov.serviceState}`,
        });
      }
    }
  }
}

async function runSeed(): Promise<void> {
  const [{ value: catCount }] = await db.select({ value: count() }).from(categories);
  if (Number(catCount) > 0) {
    await backfillCoverImages();
    return;
  }

  // 1. Platform Settings
  await db
    .insert(platformSettings)
    .values([
      { key: 'commission_rate_percent', value: '10' },
      { key: 'default_currency', value: 'NGN' },
      { key: 'launch_state', value: 'Kano' },
    ])
    .onConflictDoNothing();

  // 2. Admin Roles
  await db
    .insert(adminRoles)
    .values([
      {
        name: 'Super Admin',
        description: 'Full control over marketplace settings, commissions, verifications, and admin permissions.',
        permissions: [
          'users:manage',
          'providers:verify',
          'categories:manage',
          'bookings:manage',
          'payments:view',
          'commissions:configure',
          'subscriptions:manage',
          'disputes:resolve',
          'reviews:moderate',
          'notifications:send',
          'roles:manage',
        ],
      },
      {
        name: 'Verification Officer',
        description: 'Reviews identity documents, CAC records, COREN/ARCON licenses, and provider credentials.',
        permissions: ['providers:verify', 'reviews:moderate', 'notifications:send'],
      },
      {
        name: 'Finance & Disputes',
        description: 'Audits Naira payments, commission ledgers, subscriptions, and customer-provider disputes.',
        permissions: ['payments:view', 'disputes:resolve', 'bookings:manage'],
      },
    ])
    .onConflictDoNothing();

  // 3. Subscription Plans
  const insertedPlans = await db
    .insert(subscriptionPlans)
    .values([
      {
        code: 'free',
        nameEn: 'Free Starter',
        nameHa: 'Tsarin Kyauta',
        priceMonthlyNgn: 0,
        maxPortfolioImages: 4,
        maxTeamMembers: 1,
        visibilityBoost: 'Standard',
        analyticsAccess: false,
        featuresJson: [
          'Basic professional profile',
          'Up to 4 portfolio project images',
          'Standard Kano & Nigeria search listing',
          'Receive open job requests & send quotations',
        ],
      },
      {
        code: 'pro',
        nameEn: 'Pro Specialist',
        nameHa: 'Tsarin Kwararre (Pro)',
        priceMonthlyNgn: 7500,
        maxPortfolioImages: 20,
        maxTeamMembers: 1,
        visibilityBoost: 'Priority Search Ranking',
        analyticsAccess: true,
        featuresJson: [
          'Up to 20 high-resolution portfolio projects',
          'Enhanced priority placement in Kano LGA searches',
          'Earnings, quote conversion & response analytics',
          'Direct badge for verified fast-response specialists',
        ],
      },
      {
        code: 'business',
        nameEn: 'Business & Firm',
        nameHa: 'Tsarin Kamfani',
        priceMonthlyNgn: 22000,
        maxPortfolioImages: 60,
        maxTeamMembers: 10,
        visibilityBoost: 'Featured Studio Placement',
        analyticsAccess: true,
        featuresJson: [
          'Registered company profile & CAC showcase',
          'Up to 10 team members under one firm account',
          'Up to 60 portfolio case studies',
          'Advanced revenue, commission & team analytics',
        ],
      },
    ])
    .returning();

  const proPlan = insertedPlans.find((p) => p.code === 'pro') ?? insertedPlans[0];
  const businessPlan = insertedPlans.find((p) => p.code === 'business') ?? insertedPlans[0];
  const freePlan = insertedPlans.find((p) => p.code === 'free') ?? insertedPlans[0];

  // 4. Categories & Subcategories
  const categoryMap = new Map<string, string>();
  const subcategoryMap = new Map<string, { id: string; categoryId: string }>();

  for (const cat of SEED_CATEGORIES) {
    const [insertedCat] = await db
      .insert(categories)
      .values({
        slug: cat.slug,
        nameEn: cat.nameEn,
        nameHa: cat.nameHa,
        descriptionEn: cat.descriptionEn,
        descriptionHa: cat.descriptionHa,
        iconName: cat.iconName,
        imageUrl: cat.imageUrl,
        displayOrder: cat.displayOrder,
        isActive: true,
      })
      .returning();

    categoryMap.set(cat.slug, insertedCat.id);

    for (let i = 0; i < cat.subs.length; i++) {
      const sub = cat.subs[i];
      const [insertedSub] = await db
        .insert(subcategories)
        .values({
          categoryId: insertedCat.id,
          slug: sub.slug,
          nameEn: sub.nameEn,
          nameHa: sub.nameHa,
          requiresLicense: sub.requiresLicense,
          displayOrder: i + 1,
          isActive: true,
        })
        .returning();
      subcategoryMap.set(sub.slug, { id: insertedSub.id, categoryId: insertedCat.id });
    }
  }

  // 5. Demo Customer + Realistic Kano Providers (no unreachable random passwords)
  const [customerUser] = await db
    .insert(users)
    .values({
      uid: 'seed-customer-aminu',
      email: 'aminu.bello@aikiconnect-demo.ng',
      phone: '+2348034561122',
      fullName: 'Aminu Bello Danbatta',
      role: 'customer',
      language: 'en',
      isPhoneVerified: true,
    })
    .returning();

  await db.insert(customerProfiles).values({
    userId: customerUser.id,
    preferredState: 'Kano',
    preferredLga: 'Nassarawa',
    bio: 'Homeowner & SME operator in Nassarawa GRA, Kano.',
    totalBookings: 2,
  });

  const providerSeeds = [
    {
      uid: 'seed-prov-sadiq',
      email: 'sadiq.dambatta@aikiconnect-demo.ng',
      phone: '+2348031102201',
      fullName: 'Arc. Sadiq Muhammad Dambatta',
      avatarUrl: '/src/assets/images/category_construction_1796932344091.jpg',
      slug: 'arc-sadiq-dambatta-nassarawa',
      businessName: 'Sahel Line Architecture & Build',
      headline: 'ARCON-Registered Residential & Commercial Architect',
      bio: 'Over 11 years designing bioclimatic courtyard homes, commercial plazas, and institutional structures tailored to Northern Nigerian climate across Kano Municipal and Nassarawa GRA.',
      yearsExperience: 11,
      hourlyRateNgn: 18000,
      startingPriceNgn: 180000,
      serviceState: 'Kano',
      serviceLga: 'Nassarawa',
      serviceCity: 'Kano',
      serviceNeighborhood: 'Bompai',
      verificationLevel: 'credentials_verified',
      isLicensedRegulated: true,
      licenseNumber: 'ARCON-F/3842',
      ratingAvg: '4.92',
      reviewCount: 24,
      completedJobsCount: 31,
      subscriptionTier: 'business',
      subSlugs: ['architect', 'building-contractor'],
      skills: ['AutoCAD', 'Revit BIM', 'Passive Cooling Design', 'Kano Building Permits', 'BOQ Supervision'],
      portfolio: [
        {
          title: 'Bompai 4-Bedroom Courtyard Residence',
          description: 'Full architectural drawings, structural coordination, and thermal louver facade.',
          imageUrl: '/src/assets/images/category_construction_1796932344091.jpg',
          locationLabel: 'Nassarawa LGA, Kano',
        },
      ],
    },
    {
      uid: 'seed-prov-ibrahim',
      email: 'ibrahim.solar@aikiconnect-demo.ng',
      phone: '+2348067719920',
      fullName: 'Ibrahim Musa Kwakwaci',
      avatarUrl: '/src/assets/images/category_electrical_solar_1796932344512.jpg',
      slug: 'ibrahim-kura-solar-tarauni',
      businessName: 'Arewa SunGrid Solar & Electricals',
      headline: 'Hybrid Solar, Lithium Inverter & Industrial Wiring Specialist',
      bio: 'Designing and installing reliable 5kVA–30kVA hybrid solar systems, LiFePO4 battery banks, and surge-protected house wiring across Tarauni, Zoo Road, and Kano Municipal.',
      yearsExperience: 8,
      hourlyRateNgn: 8500,
      startingPriceNgn: 45000,
      serviceState: 'Kano',
      serviceLga: 'Tarauni',
      serviceCity: 'Kano',
      serviceNeighborhood: 'Zoo Road',
      verificationLevel: 'business_verified',
      isLicensedRegulated: false,
      licenseNumber: null,
      ratingAvg: '4.88',
      reviewCount: 39,
      completedJobsCount: 54,
      subscriptionTier: 'pro',
      subSlugs: ['solar-technician', 'inverter-technician', 'electrician'],
      skills: ['Hybrid Inverters', 'LiFePO4 Battery Sizing', '3-Phase DB Wiring', 'Earthing & Surge Protection'],
      portfolio: [
        {
          title: '10kVA Hybrid Solar Array — Zoo Road Clinic',
          description: 'Zero-downtime solar and lithium storage installation with automatic changeover.',
          imageUrl: '/src/assets/images/category_electrical_solar_1796932344512.jpg',
          locationLabel: 'Tarauni LGA, Kano',
        },
      ],
    },
    {
      uid: 'seed-prov-zainab',
      email: 'zainab.garba@aikiconnect-demo.ng',
      phone: '+2348094418802',
      fullName: 'Hajiya Zainab Garba Atelier',
      avatarUrl: '/src/assets/images/category_fashion_tailoring_1796932344740.jpg',
      slug: 'zainab-garba-atelier-fagge',
      businessName: 'Kano Heritage Stitch & Couture',
      headline: 'Master Babbar Riga Embroidery & Bespoke Kaftan Tailoring',
      bio: 'Precision tailoring, traditional Northern hand-and-machine embroidery, corporate uniforms, and bridal ensembles crafted in Fagge, Kano with nationwide dispatch.',
      yearsExperience: 14,
      hourlyRateNgn: 6000,
      startingPriceNgn: 25000,
      serviceState: 'Kano',
      serviceLga: 'Fagge',
      serviceCity: 'Kano',
      serviceNeighborhood: 'Sabon Gari',
      verificationLevel: 'identity_verified',
      isLicensedRegulated: false,
      licenseNumber: null,
      ratingAvg: '4.95',
      reviewCount: 47,
      completedJobsCount: 82,
      subscriptionTier: 'pro',
      subSlugs: ['fashion-designer', 'tailor', 'embroidery-specialist'],
      skills: ['Babbar Riga Embroidery', 'Bespoke Kaftan', 'Aso-Ebi Tailoring', 'Uniform Batch Production'],
      portfolio: [
        {
          title: 'Hand-Finished Royal Indigo Babbar Riga',
          description: 'Custom Zaria-style embroidery on heavyweight guinea brocade.',
          imageUrl: '/src/assets/images/category_fashion_tailoring_1796932344740.jpg',
          locationLabel: 'Fagge LGA, Kano',
        },
      ],
    },
    {
      uid: 'seed-prov-faruk',
      email: 'faruk.tech@aikiconnect-demo.ng',
      phone: '+2347039921144',
      fullName: 'Faruk Abdullahi Umar',
      avatarUrl: '/src/assets/images/category_digital_creative_1796932345037.jpg',
      slug: 'faruk-umar-digital-ungogo',
      businessName: 'KanoPixel Digital & Software Studio',
      headline: 'Full-Stack Web Developer, UI/UX Designer & Brand Identity Lead',
      bio: 'Building fast e-commerce platforms, inventory systems, and bilingual corporate websites for Northern Nigerian businesses in Ungogo, Farm Centre, and Abuja.',
      yearsExperience: 6,
      hourlyRateNgn: 12000,
      startingPriceNgn: 85000,
      serviceState: 'Kano',
      serviceLga: 'Ungogo',
      serviceCity: 'Kano',
      serviceNeighborhood: 'Rijiyar Zaki',
      verificationLevel: 'identity_verified',
      isLicensedRegulated: false,
      licenseNumber: null,
      ratingAvg: '4.85',
      reviewCount: 19,
      completedJobsCount: 27,
      subscriptionTier: 'pro',
      subSlugs: ['web-developer', 'ui-ux-designer', 'graphic-designer'],
      skills: ['Next.js & React', 'Figma UI/UX', 'Brand Guidelines', 'Paystack Integration', 'SEO'],
      portfolio: [
        {
          title: 'Kano Agro-Export B2B Portal',
          description: 'Responsive web catalog with multi-currency quotation engine.',
          imageUrl: '/src/assets/images/category_digital_creative_1796932345037.jpg',
          locationLabel: 'Ungogo LGA, Kano',
        },
      ],
    },
    {
      uid: 'seed-prov-amina',
      email: 'amina.civil@aikiconnect-demo.ng',
      phone: '+2348025547710',
      fullName: 'Engr. Amina Bello Sani',
      avatarUrl: '/src/assets/images/provider_portrait_kano_1796932345601.jpg',
      slug: 'engr-amina-sani-gwale',
      businessName: 'KanoCore Structural & Civil Associates',
      headline: 'COREN-Certified Civil & Structural Engineer',
      bio: 'Structural analysis, foundation soil verification, reinforced concrete detailing, and site quality supervision across Gwale, Kano Municipal, and Kumbotso.',
      yearsExperience: 9,
      hourlyRateNgn: 20000,
      startingPriceNgn: 220000,
      serviceState: 'Kano',
      serviceLga: 'Gwale',
      serviceCity: 'Kano',
      serviceNeighborhood: 'Kabuga',
      verificationLevel: 'credentials_verified',
      isLicensedRegulated: true,
      licenseNumber: 'COREN-R.41905',
      ratingAvg: '4.96',
      reviewCount: 16,
      completedJobsCount: 22,
      subscriptionTier: 'business',
      subSlugs: ['civil-engineer', 'structural-engineer', 'site-supervisor'],
      skills: ['Reinforced Concrete Design', 'Structural Integrity Audits', 'Foundation Testing', 'COREN Compliance'],
      portfolio: [],
    },
    {
      uid: 'seed-prov-bashir',
      email: 'bashir.auto@aikiconnect-demo.ng',
      phone: '+2348058821090',
      fullName: 'Bashir Lawal Autoworks',
      avatarUrl: null,
      slug: 'bashir-lawal-autoworks-dala',
      businessName: 'Dala Precision Auto Diagnostics',
      headline: 'OBD-II Vehicle Diagnostic Technician & Toyota/Honda Specialist',
      bio: 'Computerized engine scanning, hybrid battery checks, AC compressor repair, and electrical troubleshooting in Dala and Gwale.',
      yearsExperience: 10,
      hourlyRateNgn: 7000,
      startingPriceNgn: 15000,
      serviceState: 'Kano',
      serviceLga: 'Dala',
      serviceCity: 'Kano',
      serviceNeighborhood: 'Kurna Asabe',
      verificationLevel: 'phone_verified',
      isLicensedRegulated: false,
      licenseNumber: null,
      ratingAvg: '4.72',
      reviewCount: 28,
      completedJobsCount: 41,
      subscriptionTier: 'free',
      subSlugs: ['vehicle-diagnostic-technician', 'mechanic', 'auto-electrician'],
      skills: ['OBD-II Diagnostics', 'ABS & Airbag Reset', 'Auto AC Repair', 'Alternator Rebuild'],
      portfolio: [],
    },
    {
      uid: 'seed-prov-kabiru',
      email: 'kabiru.wood@aikiconnect-demo.ng',
      phone: '+2348123348901',
      fullName: 'Kabiru Haruna Workshop',
      avatarUrl: null,
      slug: 'kabiru-haruna-woodworks-kumbotso',
      businessName: 'Kumbotso Craft Furniture & Steel',
      headline: 'Custom Kitchen Cabinetry, Doors & Wrought-Iron Gates',
      bio: 'Durable mahogany doors, fitted wardrobes, modular kitchens, and welded security gates built in Kumbotso for residential estates across Kano.',
      yearsExperience: 12,
      hourlyRateNgn: 6500,
      startingPriceNgn: 40000,
      serviceState: 'Kano',
      serviceLga: 'Kumbotso',
      serviceCity: 'Kano',
      serviceNeighborhood: 'Naibawa',
      verificationLevel: 'identity_verified',
      isLicensedRegulated: false,
      licenseNumber: null,
      ratingAvg: '4.80',
      reviewCount: 15,
      completedJobsCount: 29,
      subscriptionTier: 'free',
      subSlugs: ['carpenter', 'furniture-maker', 'welder', 'metal-fabricator'],
      skills: ['Fitted Kitchens', 'Panel Doors', 'Arc & MIG Welding', 'Security Railings'],
      portfolio: [],
    },
    {
      uid: 'seed-prov-halima',
      email: 'halima.tax@aikiconnect-demo.ng',
      phone: '+2348036674411',
      fullName: 'Halima Yusuf & Co. Advisory',
      avatarUrl: null,
      slug: 'halima-yusuf-cpa-kano-municipal',
      businessName: 'KanoLedger Accounting & CAC Advisory',
      headline: 'ICAN-Licensed Accountant, FIRS Tax & CAC Business Registration',
      bio: 'Bookkeeping, FIRS/KIRS tax filings, audited financial statements, and fast CAC business name or LLC registration for Kano entrepreneurs.',
      yearsExperience: 8,
      hourlyRateNgn: 15000,
      startingPriceNgn: 35000,
      serviceState: 'Kano',
      serviceLga: 'Kano Municipal',
      serviceCity: 'Kano',
      serviceNeighborhood: 'Kofar Nassarawa',
      verificationLevel: 'credentials_verified',
      isLicensedRegulated: true,
      licenseNumber: 'ICAN-MB/54210',
      ratingAvg: '4.91',
      reviewCount: 21,
      completedJobsCount: 36,
      subscriptionTier: 'pro',
      subSlugs: ['accountant', 'tax-consultant', 'business-registration-consultant'],
      skills: ['CAC Registration', 'FIRS TaxPro Max', 'Monthly Bookkeeping', 'SME Payroll'],
      portfolio: [],
    },
    {
      uid: 'seed-prov-yusuf',
      email: 'yusuf.lens@aikiconnect-demo.ng',
      phone: '+2348189023344',
      fullName: 'Yusuf Tijjani Visuals',
      avatarUrl: null,
      slug: 'yusuf-tijjani-visuals-nassarawa',
      businessName: 'NorthLight Photo & Cinema',
      headline: 'Wedding, Corporate Event Photography & 4K Commercial Video',
      bio: 'Crisp editorial wedding coverage, corporate documentaries, and product shoots across Kano State and Abuja.',
      yearsExperience: 7,
      hourlyRateNgn: 10000,
      startingPriceNgn: 60000,
      serviceState: 'Kano',
      serviceLga: 'Nassarawa',
      serviceCity: 'Kano',
      serviceNeighborhood: 'Hotoro',
      verificationLevel: 'phone_verified',
      isLicensedRegulated: false,
      licenseNumber: null,
      ratingAvg: '4.77',
      reviewCount: 14,
      completedJobsCount: 23,
      subscriptionTier: 'free',
      subSlugs: ['photographer', 'videographer', 'event-photographer', 'video-editor'],
      skills: ['4K Cinema Coverage', 'Color Grading', 'Event Lighting', 'Same-Day Edits'],
      portfolio: [],
    },
    {
      uid: 'seed-prov-grace',
      email: 'grace.clean@aikiconnect-demo.ng',
      phone: '+2348061124455',
      fullName: 'SparkleKano Facility Care',
      avatarUrl: null,
      slug: 'sparklekano-facility-tarauni',
      businessName: 'SparkleKano Cleaning & Fumigation',
      headline: 'Post-Construction Deep Cleaning, Office Care & Pest Control',
      bio: 'Eco-safe indoor fumigation, post-renovation deep cleaning, and scheduled office janitorial teams in Tarauni, Nassarawa, and Fagge.',
      yearsExperience: 5,
      hourlyRateNgn: 5000,
      startingPriceNgn: 20000,
      serviceState: 'Kano',
      serviceLga: 'Tarauni',
      serviceCity: 'Kano',
      serviceNeighborhood: 'Gyadi-Gyadi',
      verificationLevel: 'unverified',
      isLicensedRegulated: false,
      licenseNumber: null,
      ratingAvg: '4.60',
      reviewCount: 7,
      completedJobsCount: 11,
      subscriptionTier: 'free',
      subSlugs: ['house-cleaner', 'office-cleaner', 'pest-control-specialist'],
      skills: ['Post-Build Cleaning', 'Safe Fumigation', 'Sofa Steam Wash'],
      portfolio: [],
    },
  ];

  const createdProviders: Array<{ profileId: string; userId: string; businessName: string }> = [];

  for (const p of providerSeeds) {
    const [pUser] = await db
      .insert(users)
      .values({
        uid: p.uid,
        email: p.email,
        phone: p.phone,
        fullName: p.fullName,
        role: 'provider',
        language: 'en',
        avatarUrl: p.avatarUrl,
        isPhoneVerified: p.verificationLevel !== 'unverified',
      })
      .returning();

    const coverMeta = SEED_PROVIDER_COVERS[p.slug];
    const [pProfile] = await db
      .insert(providerProfiles)
      .values({
        userId: pUser.id,
        slug: p.slug,
        businessName: p.businessName,
        headline: p.headline,
        bio: p.bio,
        coverImageUrl: coverMeta?.coverImageUrl || p.portfolio[0]?.imageUrl || p.avatarUrl || null,
        yearsExperience: p.yearsExperience,
        hourlyRateNgn: p.hourlyRateNgn,
        startingPriceNgn: p.startingPriceNgn,
        serviceState: p.serviceState,
        serviceLga: p.serviceLga,
        serviceCity: p.serviceCity,
        serviceNeighborhood: p.serviceNeighborhood,
        serviceRadiusKm: 30,
        isAvailable: true,
        verificationLevel: p.verificationLevel,
        isLicensedRegulated: p.isLicensedRegulated,
        licenseNumber: p.licenseNumber,
        ratingAvg: p.ratingAvg,
        reviewCount: p.reviewCount,
        completedJobsCount: p.completedJobsCount,
        subscriptionTier: p.subscriptionTier,
      })
      .returning();

    createdProviders.push({ profileId: pProfile.id, userId: pUser.id, businessName: p.businessName });

    for (const subSlug of p.subSlugs) {
      const subInfo = subcategoryMap.get(subSlug);
      if (subInfo) {
        await db.insert(providerServices).values({
          providerId: pProfile.id,
          categoryId: subInfo.categoryId,
          subcategoryId: subInfo.id,
          basePriceNgn: p.startingPriceNgn,
        });
      }
    }

    for (const skill of p.skills) {
      await db.insert(providerSkills).values({
        providerId: pProfile.id,
        skillName: skill,
      });
    }

    for (const port of p.portfolio) {
      await db.insert(providerPortfolio).values({
        providerId: pProfile.id,
        title: port.title,
        description: port.description,
        imageUrl: port.imageUrl,
        locationLabel: port.locationLabel,
      });
    }

    const plan =
      p.subscriptionTier === 'business'
        ? businessPlan
        : p.subscriptionTier === 'pro'
        ? proPlan
        : freePlan;

    await db.insert(subscriptions).values({
      providerId: pProfile.id,
      planId: plan.id,
      status: 'active',
      endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    if (p.verificationLevel === 'unverified') {
      await db.insert(verifications).values({
        providerId: pProfile.id,
        requestedLevel: 'identity_verified',
        documentType: 'NIN',
        documentRef: 'NIN-SUBMITTED-REVIEW-091',
        status: 'pending',
      });
    }
  }

  // 6. Sample Open Job Request + Completed Booking + Review + Conversation so marketplace flows are rich right away
  const solarSub = subcategoryMap.get('solar-technician');
  const firstProvider = createdProviders[1]; // Arewa SunGrid Solar
  if (solarSub && firstProvider) {
    const [sampleJob] = await db
      .insert(jobRequests)
      .values({
        customerId: customerUser.id,
        categoryId: solarSub.categoryId,
        subcategoryId: solarSub.id,
        title: '5kVA Hybrid Solar & Inverter Installation in Nassarawa GRA',
        description:
          'Need a certified solar technician to supply and install a 5kVA hybrid inverter with lithium battery backup for a 3-bedroom residence near Bompai Road.',
        state: 'Kano',
        lga: 'Nassarawa',
        city: 'Kano',
        neighborhood: 'Bompai',
        budgetNgn: 450000,
        preferredDate: '2026-12-18',
        status: 'Quoted',
      })
      .returning();

    await db.insert(quotes).values({
      jobRequestId: sampleJob.id,
      providerId: firstProvider.profileId,
      amountNgn: 420000,
      estimatedDays: 2,
      message: 'Includes full rooftop mounting rail, 6mm DC cabling, AC/DC surge arrestors, and 12-month workmanship warranty.',
      status: 'pending',
    });

    const [completedJob] = await db
      .insert(jobRequests)
      .values({
        customerId: customerUser.id,
        targetProviderId: firstProvider.profileId,
        categoryId: solarSub.categoryId,
        subcategoryId: solarSub.id,
        title: 'Distribution Board Surge Protection Upgrade',
        description: 'Replace 3-phase changeover switch and install earthing rod in Hotoro.',
        state: 'Kano',
        lga: 'Nassarawa',
        city: 'Kano',
        neighborhood: 'Hotoro',
        budgetNgn: 65000,
        status: 'Completed',
      })
      .returning();

    const [completedQuote] = await db
      .insert(quotes)
      .values({
        jobRequestId: completedJob.id,
        providerId: firstProvider.profileId,
        amountNgn: 60000,
        estimatedDays: 1,
        message: 'Same-day earthing and industrial changeover installation.',
        status: 'accepted',
      })
      .returning();

    const [completedBooking] = await db
      .insert(bookings)
      .values({
        bookingCode: 'AKC-KNO-1042',
        jobRequestId: completedJob.id,
        quoteId: completedQuote.id,
        customerId: customerUser.id,
        providerId: firstProvider.profileId,
        agreedAmountNgn: 60000,
        status: 'Completed',
        paymentStatus: 'unpaid',
        startedAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000),
        completedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        customerConfirmedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      })
      .returning();

    await db.insert(reviews).values({
      bookingId: completedBooking.id,
      customerId: customerUser.id,
      providerId: firstProvider.profileId,
      rating: 5,
      comment: 'Arrived on time at Hotoro, tested voltage balance cleanly, and left neat labeling on the breaker box.',
      moderationStatus: 'published',
    });

    const [conv] = await db
      .insert(conversations)
      .values({
        bookingId: completedBooking.id,
        jobRequestId: sampleJob.id,
        subject: '5kVA Solar Inspection — Nassarawa GRA',
      })
      .returning();

    await db.insert(conversationParticipants).values([
      { conversationId: conv.id, userId: customerUser.id },
      { conversationId: conv.id, userId: firstProvider.userId },
    ]);

    await db.insert(messages).values([
      {
        conversationId: conv.id,
        senderId: customerUser.id,
        body: 'Sannu Malam Ibrahim, when can you come check the roof slope in Bompai?',
        bookingRef: 'AKC-KNO-1042',
        isRead: true,
      },
      {
        conversationId: conv.id,
        senderId: firstProvider.userId,
        body: 'Ina nan lafiya! I can inspect at 10:00 AM tomorrow and share the exact load calculation.',
        bookingRef: 'AKC-KNO-1042',
        isRead: false,
      },
    ]);

    await db.insert(notifications).values({
      userId: customerUser.id,
      type: 'quote',
      title: 'New Quotation Received',
      body: 'Arewa SunGrid Solar & Electricals submitted a ₦420,000 quotation for your 5kVA Solar request.',
      linkPath: '/dashboard',
    });
  }
}

export async function isUserAdmin(userId: string, email: string, role: string): Promise<boolean> {
  if (role === 'admin') return true;
  if (email.toLowerCase() === 'us6311749@gmail.com') return true;
  const rows = await db
    .select({ id: adminRoles.id })
    .from(adminRoles)
    .limit(1);
  void rows;
  const adminMatch = await db.query.adminUsers?.findFirst?.({
    where: (au, { eq: eqFn }) => eqFn(au.userId, userId),
  });
  return Boolean(adminMatch);
}

export async function getPlatformCommissionRate(): Promise<number> {
  const row = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'commission_rate_percent'))
    .limit(1);
  if (row[0]) {
    const parsed = Number(row[0].value);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 50) return parsed;
  }
  return 10;
}
