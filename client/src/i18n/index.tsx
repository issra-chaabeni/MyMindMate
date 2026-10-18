import { useCallback } from 'react';
import type { Language } from '../types/api';
import { useAppearance } from '../providers/AppearanceProvider';

/**
 * Translation dictionary.
 *
 * English is the source of truth and the default. French and Arabic entries are
 * provided for the shared interface language so the product can be localised
 * cleanly; longer feature copy that has not been translated yet falls back to
 * English rather than showing a key. See README → Internationalisation.
 */
export const translations = {
  en: {
    'app.name': 'MindMate AI',
    'app.tagline': 'Your pace. Your space. Your progress.',
    'nav.home': 'Home',
    'nav.assistant': 'AI Study Assistant',
    'nav.planner': 'Study Planner',
    'nav.music': 'Study With Music',
    'nav.mood': 'Mood & Wellbeing',
    'nav.progress': 'My Progress',
    'nav.saved': 'Saved Materials',
    'nav.settings': 'Settings',
    'action.signIn': 'Sign in',
    'action.signUp': 'Create account',
    'action.signOut': 'Sign out',
    'action.save': 'Save',
    'action.cancel': 'Cancel',
    'action.delete': 'Delete',
    'action.edit': 'Edit',
    'action.close': 'Close',
    'action.retry': 'Try again',
    'action.start': 'Start',
    'action.pause': 'Pause',
    'action.resume': 'Resume',
    'action.stop': 'Stop',
    'action.skip': 'Skip for now',
    'action.continue': 'Continue',
    'action.openMenu': 'Open menu',
    'state.loading': 'One moment…',
    'state.empty': 'Nothing here yet',
    'state.error': 'Something went wrong',
    'state.offline': 'You appear to be offline',
    'a11y.skipToContent': 'Skip to main content',
    'dashboard.greeting': 'Hello',
    'dashboard.today': 'today',
    'quote.refresh': 'Another quote',
    'quote.save': 'Save quote',
    'quote.saved': 'Saved',
    'mood.title': 'How are you arriving today?',
    'mood.disclaimer':
      'These are general wellbeing suggestions, not medical advice, and MindMate cannot assess how you are feeling.',
    'session.start': 'Start a session',
    'session.finish': 'Finish session',
    'language.label': 'Language',
  },
  fr: {
    'app.name': 'MindMate AI',
    'app.tagline': 'Ton rythme. Ton espace. Tes progrès.',
    'nav.home': 'Accueil',
    'nav.assistant': 'Assistant IA',
    'nav.planner': 'Planificateur',
    'nav.music': 'Étudier avec de la musique',
    'nav.mood': 'Humeur et bien-être',
    'nav.progress': 'Mes progrès',
    'nav.saved': 'Éléments enregistrés',
    'nav.settings': 'Réglages',
    'action.signIn': 'Se connecter',
    'action.signUp': 'Créer un compte',
    'action.signOut': 'Se déconnecter',
    'action.save': 'Enregistrer',
    'action.cancel': 'Annuler',
    'action.delete': 'Supprimer',
    'action.edit': 'Modifier',
    'action.close': 'Fermer',
    'action.retry': 'Réessayer',
    'action.start': 'Démarrer',
    'action.pause': 'Pause',
    'action.resume': 'Reprendre',
    'action.stop': 'Arrêter',
    'action.skip': 'Passer pour le moment',
    'action.continue': 'Continuer',
    'action.openMenu': 'Ouvrir le menu',
    'state.loading': 'Un instant…',
    'state.empty': 'Rien pour le moment',
    'state.error': 'Une erreur est survenue',
    'state.offline': 'Tu sembles hors ligne',
    'a11y.skipToContent': 'Aller au contenu principal',
    'dashboard.greeting': 'Bonjour',
    'dashboard.today': "aujourd'hui",
    'quote.refresh': 'Une autre citation',
    'quote.save': 'Enregistrer la citation',
    'quote.saved': 'Enregistrée',
    'mood.title': 'Comment arrives-tu aujourd’hui ?',
    'mood.disclaimer':
      'Ces suggestions concernent le bien-être général, ce n’est pas un avis médical, et MindMate ne peut pas évaluer ton état.',
    'session.start': 'Commencer une session',
    'session.finish': 'Terminer la session',
    'language.label': 'Langue',
  },
  ar: {
    'app.name': 'مايند ميت AI',
    'app.tagline': 'وتيرتك. مساحتك. تقدّمك.',
    'nav.home': 'الرئيسية',
    'nav.assistant': 'مساعد الدراسة الذكي',
    'nav.planner': 'مخطط الدراسة',
    'nav.music': 'الدراسة مع الموسيقى',
    'nav.mood': 'المزاج والعافية',
    'nav.progress': 'تقدّمي',
    'nav.saved': 'المواد المحفوظة',
    'nav.settings': 'الإعدادات',
    'action.signIn': 'تسجيل الدخول',
    'action.signUp': 'إنشاء حساب',
    'action.signOut': 'تسجيل الخروج',
    'action.save': 'حفظ',
    'action.cancel': 'إلغاء',
    'action.delete': 'حذف',
    'action.edit': 'تعديل',
    'action.close': 'إغلاق',
    'action.retry': 'إعادة المحاولة',
    'action.start': 'ابدأ',
    'action.pause': 'إيقاف مؤقت',
    'action.resume': 'استئناف',
    'action.stop': 'إنهاء',
    'action.skip': 'تخطَّ الآن',
    'action.continue': 'متابعة',
    'action.openMenu': 'افتح القائمة',
    'state.loading': 'لحظة واحدة…',
    'state.empty': 'لا يوجد شيء بعد',
    'state.error': 'حدث خطأ ما',
    'state.offline': 'يبدو أنك غير متصل',
    'a11y.skipToContent': 'انتقل إلى المحتوى',
    'dashboard.greeting': 'مرحبًا',
    'dashboard.today': 'اليوم',
    'quote.refresh': 'اقتباس آخر',
    'quote.save': 'احفظ الاقتباس',
    'quote.saved': 'محفوظ',
    'mood.title': 'كيف حالك اليوم؟',
    'mood.disclaimer': 'هذه اقتراحات عامة للعافية، وليست نصيحة طبية، ولا يمكن لتطبيق مايند ميت تقييم حالتك.',
    'session.start': 'ابدأ جلسة',
    'session.finish': 'أنهِ الجلسة',
    'language.label': 'اللغة',
  },
} as const;

export type TranslationKey = keyof (typeof translations)['en'];

export function useTranslation() {
  const { language } = useAppearance();

  const t = useCallback(
    (key: TranslationKey): string => {
      const dictionary = translations[language as Language] ?? translations.en;
      return (dictionary as Record<string, string>)[key] ?? translations.en[key] ?? key;
    },
    [language],
  );

  return { t, language, isRtl: language === 'ar' };
}
