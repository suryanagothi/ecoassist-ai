import type { EcosystemPart, SDGCode, Topic } from '../types';

export const TOPICS: {
  id: Topic;
  label: string;
  color: string;
  bg: string;
  border: string;
  example: string;
}[] = [
  {
    id: 'water',
    label: 'Water',
    color: '#1D6F8A',
    bg: '#E6F2F6',
    border: '#B8DAE5',
    example: 'How do I save water in a hostel washroom?',
  },
  {
    id: 'electricity',
    label: 'Electricity',
    color: '#B57116',
    bg: '#FDF3E3',
    border: '#F0D3A1',
    example: 'How can I stop vampire power from chargers?',
  },
  {
    id: 'waste',
    label: 'Waste',
    color: '#5B6E43',
    bg: '#EEF3E7',
    border: '#C9D8B8',
    example: 'How should I segregate wet and dry waste?',
  },
  {
    id: 'recycling',
    label: 'Recycling',
    color: '#2D6A4F',
    bg: '#E6F2EC',
    border: '#B5DAC8',
    example: 'Where should old cables and batteries go?',
  },
  {
    id: 'climate change',
    label: 'Climate Change',
    color: '#8C4E3C',
    bg: '#F8ECE8',
    border: '#E5C4B9',
    example: 'What is the difference between mitigation and adaptation?',
  },
];

export const SDG_META: Record<
  SDGCode,
  {
    code: SDGCode;
    shortTitle: string;
    fullTitle: string;
    color: string;
    lightBg: string;
  }
> = {
  1: { code: 1, shortTitle: 'No Poverty', fullTitle: 'SDG 1: No Poverty', color: '#E5243B', lightBg: '#FDE8EB' },
  2: { code: 2, shortTitle: 'Zero Hunger', fullTitle: 'SDG 2: Zero Hunger', color: '#DDA63A', lightBg: '#FBF3E0' },
  3: { code: 3, shortTitle: 'Good Health', fullTitle: 'SDG 3: Good Health & Well-being', color: '#4C9F38', lightBg: '#EBF5E8' },
  4: { code: 4, shortTitle: 'Education', fullTitle: 'SDG 4: Quality Education', color: '#C5192D', lightBg: '#FCE8EA' },
  5: { code: 5, shortTitle: 'Gender Eq.', fullTitle: 'SDG 5: Gender Equality', color: '#FF3A21', lightBg: '#FFEBE8' },
  6: { code: 6, shortTitle: 'Clean Water', fullTitle: 'SDG 6: Clean Water & Sanitation', color: '#26BDE2', lightBg: '#E6F7FC' },
  7: { code: 7, shortTitle: 'Clean Energy', fullTitle: 'SDG 7: Affordable & Clean Energy', color: '#E5A812', lightBg: '#FDF6DF' },
  8: { code: 8, shortTitle: 'Decent Work', fullTitle: 'SDG 8: Decent Work & Economic Growth', color: '#A21942', lightBg: '#F7E5EB' },
  9: { code: 9, shortTitle: 'Innovation', fullTitle: 'SDG 9: Industry, Innovation & Infrastructure', color: '#FD6925', lightBg: '#FFF0E8' },
  10: { code: 10, shortTitle: 'Equality', fullTitle: 'SDG 10: Reduced Inequalities', color: '#DD1367', lightBg: '#FCE6EF' },
  11: { code: 11, shortTitle: 'Cities', fullTitle: 'SDG 11: Sustainable Cities & Communities', color: '#E0821A', lightBg: '#FDF1E3' },
  12: { code: 12, shortTitle: 'Consumption', fullTitle: 'SDG 12: Responsible Consumption & Production', color: '#A87D1D', lightBg: '#F9F2E2' },
  13: { code: 13, shortTitle: 'Climate', fullTitle: 'SDG 13: Climate Action', color: '#3F7E44', lightBg: '#E8F3E9' },
  14: { code: 14, shortTitle: 'Below Water', fullTitle: 'SDG 14: Life Below Water', color: '#0A97D9', lightBg: '#E6F4FC' },
  15: { code: 15, shortTitle: 'On Land', fullTitle: 'SDG 15: Life on Land', color: '#56C02B', lightBg: '#ECF8E6' },
  16: { code: 16, shortTitle: 'Peace & Justice', fullTitle: 'SDG 16: Peace, Justice & Strong Institutions', color: '#00689D', lightBg: '#E4F0F6' },
  17: { code: 17, shortTitle: 'Partnerships', fullTitle: 'SDG 17: Partnerships for the Goals', color: '#19486A', lightBg: '#E7EEF3' },
};

export const SDG_ORDER: SDGCode[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17,
];

export const ECOSYSTEM_META: Record<
  EcosystemPart,
  {
    label: string;
    description: string;
    color: string;
  }
> = {
  river: {
    label: 'River',
    description: 'Clarifies and ripples with water habits',
    color: '#1D6F8A',
  },
  solar: {
    label: 'Solar Panels',
    description: 'Brightens and energizes with electricity habits',
    color: '#D98B2B',
  },
  trees: {
    label: 'Trees & Canopy',
    description: 'Grows taller and blooms with recycling & green actions',
    color: '#2D6A4F',
  },
  streets: {
    label: 'Clean Streets',
    description: 'Clears litter and activates sorted bins with waste actions',
    color: '#5B6E43',
  },
  sky: {
    label: 'Sky',
    description: 'Clears haze into sunlit sky with climate actions',
    color: '#4F89A6',
  },
};
