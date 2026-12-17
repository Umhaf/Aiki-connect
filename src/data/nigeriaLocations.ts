export interface StateLgaMap {
  state: string;
  lgas: string[];
  featuredNeighborhoods?: Record<string, string[]>;
}

export const KANO_PRIORITY_LGAS = [
  'Kano Municipal',
  'Nassarawa',
  'Tarauni',
  'Fagge',
  'Gwale',
  'Dala',
  'Kumbotso',
  'Ungogo',
] as const;

export const NIGERIA_STATES_LGAS: StateLgaMap[] = [
  {
    state: 'Kano',
    lgas: [
      'Kano Municipal',
      'Nassarawa',
      'Tarauni',
      'Fagge',
      'Gwale',
      'Dala',
      'Kumbotso',
      'Ungogo',
      'Ajingi',
      'Albasu',
      'Bagwai',
      'Bebeji',
      'Bichi',
      'Bunkure',
      'Dambatta',
      'Dawakin Kudu',
      'Dawakin Tofa',
      'Doguwa',
      'Gabasawa',
      'Garko',
      'Garun Mallam',
      'Gaya',
      'Gezawa',
      'Gwarzo',
      'Kabo',
      'Karaye',
      'Kibiya',
      'Kiru',
      'Kunchi',
      'Kura',
      'Madobi',
      'Makoda',
      'Minjibir',
      'Rano',
      'Rimin Gado',
      'Rogo',
      'Shanono',
      'Sumaila',
      'Takai',
      'Tofa',
      'Tsanyawa',
      'Tudun Wada',
      'Warawa',
      'Wudil',
    ],
    featuredNeighborhoods: {
      'Kano Municipal': ['Kofar Nassarawa', 'Jakara', 'Zango', 'Sharada Phase I', 'Kofar Mata'],
      'Nassarawa': ['Bompai', 'GRA Nassarawa', 'Hotoro', 'Dakata', 'Badawa', 'Kawo'],
      'Tarauni': ['Zoo Road', 'Farm Centre', 'Gyadi-Gyadi', 'Unguwa Uku', 'Darmanawa'],
      'Fagge': ['Sabon Gari', 'Fagge Central', 'Kwachiri', 'Rijiyar Lemo'],
      'Gwale': ['Dorayi', 'Kabuga', 'Janbulo', 'Mandawari', 'Sani Mainagge'],
      'Dala': ['Gobirawa', 'Kurna Asabe', 'Gwammaja', 'Adakawa', 'Yalwa'],
      'Kumbotso': ['Panshekara', 'Challawa', 'Naibawa', 'Mariri', 'Danbare'],
      'Ungogo': ['Rijiyar Zaki', 'Bachirawa', 'Panisau', 'Gayawa', 'Zango'],
    },
  },
  {
    state: 'FCT Abuja',
    lgas: ['Abaji', 'Abuja Municipal (AMAC)', 'Bwari', 'Gwagwalada', 'Kuje', 'Kwali'],
  },
  {
    state: 'Lagos',
    lgas: ['Agege', 'Alimosho', 'Apapa', 'Eti-Osa', 'Ikeja', 'Ikorodu', 'Kosofe', 'Lagos Island', 'Lagos Mainland', 'Surulere'],
  },
  {
    state: 'Kaduna',
    lgas: ['Chikun', 'Igabi', 'Kaduna North', 'Kaduna South', 'Kafanchan', 'Sabon Gari', 'Zaria'],
  },
  {
    state: 'Katsina',
    lgas: ['Daura', 'Funtua', 'Katsina', 'Malumfashi', 'Dutsin-Ma'],
  },
  {
    state: 'Jigawa',
    lgas: ['Dutse', 'Gumel', 'Hadejia', 'Kazaure', 'Ringim'],
  },
  {
    state: 'Rivers',
    lgas: ['Eleme', 'Ikwerre', 'Obio-Akpor', 'Oyigbo', 'Port Harcourt'],
  },
  {
    state: 'Oyo',
    lgas: ['Ibadan North', 'Ibadan North-East', 'Ibadan South-West', 'Ogbomosho North', 'Oyo East'],
  },
  {
    state: 'Bauchi',
    lgas: ['Azare', 'Bauchi', 'Katagum', 'Misau', 'Toro'],
  },
  {
    state: 'Sokoto',
    lgas: ['Bodinga', 'Sokoto North', 'Sokoto South', 'Tambuwal', 'Wamakko'],
  },
  {
    state: 'Borno',
    lgas: ['Bama', 'Biu', 'Jere', 'Konduga', 'Maiduguri'],
  },
  {
    state: 'Enugu',
    lgas: ['Enugu East', 'Enugu North', 'Enugu South', 'Nsukka', 'Udi'],
  },
  {
    state: 'Anambra',
    lgas: ['Awka North', 'Awka South', 'Nnewi North', 'Onitsha North', 'Onitsha South'],
  },
  {
    state: 'Delta',
    lgas: ['Asaba (Oshimili South)', 'Effurun (Uvwie)', 'Sapele', 'Ughelli North', 'Warri South'],
  },
  {
    state: 'Ogun',
    lgas: ['Abeokuta North', 'Abeokuta South', 'Ado-Odo/Ota', 'Ijebu Ode', 'Sagamu'],
  },
];

export const ALL_NIGERIAN_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno',
  'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT Abuja', 'Gombe',
  'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara',
  'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau',
  'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara',
];

export function getLgasForState(state: string): string[] {
  const found = NIGERIA_STATES_LGAS.find((s) => s.state === state);
  if (found) return found.lgas;
  return [`${state} Central`, `${state} North`, `${state} South`];
}

export function getNeighborhoodsForLga(state: string, lga: string): string[] {
  const found = NIGERIA_STATES_LGAS.find((s) => s.state === state);
  if (found?.featuredNeighborhoods?.[lga]) {
    return found.featuredNeighborhoods[lga];
  }
  return ['Central Business Area', 'GRA', 'Main Market District'];
}
