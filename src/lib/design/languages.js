/*
  The studio's translator: the languages it writes in, each with the lettering (a key of FONTS in textArt.js) its
  script needs. Latin-letter languages keep the lettering the customer chose. Keep the codes in step with the
  server's list (TranslateService.LANGS).
*/
export const LANGUAGES = [
  { code: 'ur', name: 'Urdu', native: 'اردو', font: 'urdu' },
  { code: 'ar', name: 'Arabic', native: 'العربية', font: 'naskh' },
  { code: 'fa', name: 'Persian', native: 'فارسی', font: 'naskh' },
  { code: 'pa', name: 'Punjabi (Shahmukhi)', native: 'پنجابی', font: 'urdu' },
  { code: 'sd', name: 'Sindhi', native: 'سنڌي', font: 'naskh' },
  { code: 'ps', name: 'Pashto', native: 'پښتو', font: 'naskh' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', font: 'deva' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা', font: 'beng' },
  { code: 'zh', name: 'Chinese', native: '中文', font: 'sc' },
  { code: 'ja', name: 'Japanese', native: '日本語', font: 'jp' },
  { code: 'ko', name: 'Korean', native: '한국어', font: 'kr' },
  { code: 'ru', name: 'Russian', native: 'Русский', font: 'noto' },
  { code: 'tr', name: 'Turkish', native: 'Türkçe' },
  { code: 'es', name: 'Spanish', native: 'Español' },
  { code: 'fr', name: 'French', native: 'Français' },
  { code: 'de', name: 'German', native: 'Deutsch' },
  { code: 'it', name: 'Italian', native: 'Italiano' },
  { code: 'pt', name: 'Portuguese', native: 'Português' },
];
export const langOf = (code) => LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
