import React from 'react';
import {
  House, ShoppingCart, Utensils, TrainFront, PartyPopper, Repeat, PiggyBank, Wallet, Briefcase, HeartPulse, CodeXml, Landmark, Keyboard, Backpack, Footprints,
  Coffee, Gift, Plane, Car, Zap, Wifi, Smartphone, Music, Shirt, Dumbbell, Fuel, Sparkles, GraduationCap, BookOpen, Heart
} from 'lucide-react';

// A fixed set of line icons the user can pick from for categories and wishes (stored as the kebab-case name).
const MAP = {
  'house': House, 'shopping-cart': ShoppingCart, 'utensils': Utensils, 'train-front': TrainFront, 'party-popper': PartyPopper, 'repeat': Repeat, 'piggy-bank': PiggyBank,
  'wallet': Wallet, 'briefcase': Briefcase, 'heart-pulse': HeartPulse, 'code-xml': CodeXml, 'landmark': Landmark, 'keyboard': Keyboard, 'backpack': Backpack, 'footprints': Footprints,
  'coffee': Coffee, 'gift': Gift, 'plane': Plane, 'car': Car, 'zap': Zap, 'wifi': Wifi, 'smartphone': Smartphone, 'music': Music, 'shirt': Shirt, 'dumbbell': Dumbbell, 'fuel': Fuel,
  'sparkles': Sparkles, 'graduation-cap': GraduationCap, 'book-open': BookOpen, 'heart': Heart
};
import { FINANCE_ICONS } from '../lib/finance';
export const ICON_NAMES = FINANCE_ICONS.filter((n) => MAP[n]);
export function Icon({ name, size = 18, ...rest }) {
  const C = MAP[name] || Wallet;
  return <C size={size} strokeWidth={1.6} aria-hidden="true" {...rest} />;
}
