/**
 * User and subscription type definitions
 */

export enum SubscriptionTier {
  FREE = 'free',
  PREMIUM = 'premium',
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  username?: string; // from profiles table
  bio?: string;      // from profiles table
  subscriptionTier: SubscriptionTier;
  avatar?: string;
  createdAt: Date;
  morphology?: string; // e.g., 'triangle', 'hourglass'
  colorimetry?: string; // e.g., 'winter', 'summer'

  // Style Questionnaire & Physical Profile Fields ("Dinos cómo eres")
  age?: number;
  ageRange?: 'under_18' | '18_24' | '25_34' | '35_44' | '45_plus' | '18-24' | '25-34' | '35-44' | '45-54' | '55+';
  gender?: 'woman' | 'man' | 'other';
  height?: number; // in cm
  heightRange?: 'short' | 'medium' | 'tall';
  bodyType?: string; // e.g., 'reloj_de_arena', 'caderas_anchas', 'atletico', 'abombado', 'esbelto'
  eyeColor?: string; // e.g., 'marron_oscuro', 'marron_claro', 'verde', 'azul', 'gris', 'negro'
  hairColor?: string; // e.g., 'negro', 'castano_oscuro', 'castano_claro', 'rubio', 'pelirrojo', 'gris_platino'
  preferredStyles?: string[]; // e.g., ['casual', 'sporty', 'elegant']
  usesAccessories?: boolean;
  accessoriesStyle?: string; // 'minimalista' | 'llamativo' | 'clasico' | 'urbano' | 'ninguno'
  visualStylePreferences?: string[]; // IDs of selected images from visual quiz
  styleCompleted?: boolean; // Has completed the style questionnaire
  isPrivate?: boolean; // Profile privacy
  language?: 'es' | 'en' | 'fr' | 'de' | 'it' | 'pt'; // User UI language
  notificationSettings?: { push: boolean; email: boolean } | any;
  kloeTrialMessagesUsed?: number; // Count of free daily messages used with Kloe (out of 3)
  subscriptionPlan?: 'monthly' | 'yearly' | 'lifetime' | 'none';
  subscriptionStatus?: string;
  subscriptionPeriodEnd?: string | Date;
  isPermanentPremium?: boolean;
  stripeCustomerId?: string;
  isWithinGracePeriod?: boolean;
  graceDaysRemaining?: number;
}

export interface UserPreferences {
  favoriteColors?: string[];
  style?: string;
  sizes?: {
    top?: string;
    bottom?: string;
    shoe?: string;
  };
}

// Style Quiz Image Option
export interface StyleImageOption {
  id: string;
  imageUrl: string;
  styleTag: string; // e.g., 'minimalist', 'boho', 'street', 'classic'
  category?: string;
}
