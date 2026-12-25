const ARABIC_MARKS = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL = /\u0640/g;
const DIRECTION_MARKS = /[\u200c\u200d\u200e\u200f]/g;

/** يزيل التشكيل ويوحّد الألف والياء والتاء المربوطة والهمزات لتسهيل البحث العربي. */
export function normalizeArabic(value: unknown): string {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(ARABIC_MARKS, '')
    .replace(TATWEEL, '')
    .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
    .replace(/[\u0649\u0626]/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0624/g, '\u0648')
    .toLowerCase()
    .replace(DIRECTION_MARKS, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(query: unknown): string[] {
  const normalized = normalizeArabic(query);
  if (!normalized) return [];
  return [...new Set(normalized.split(' ').filter(Boolean))];
}

export interface SearchableApp {
  name: string;
  nameEn?: string | null;
  developerName?: string | null;
  subtitle?: string | null;
  description?: string | null;
  bundleId?: string | null;
  categoryNameAr?: string | null;
  categoryNameEn?: string | null;
}

interface SearchField {
  weight: number;
  text: string;
}

function buildFields(app: SearchableApp): SearchField[] {
  const fields: SearchField[] = [
    { weight: 100, text: normalizeArabic(app.name) },
    { weight: 80, text: normalizeArabic(app.nameEn) },
    { weight: 65, text: normalizeArabic(app.developerName) },
    { weight: 54, text: normalizeArabic(app.subtitle) },
    { weight: 38, text: normalizeArabic(`${app.categoryNameAr ?? ''} ${app.categoryNameEn ?? ''}`.trim()) },
    { weight: 30, text: normalizeArabic(app.description) },
    { weight: 24, text: normalizeArabic(app.bundleId) },
  ];
  return fields.filter((field) => field.text.length > 0);
}

/** يعيد درجة تطابق أعلى من صفر عندما تحتوي جميع كلمات الاستعلام على تطابق. */
export function scoreSearchApp(app: SearchableApp, tokens: string[]): number {
  if (tokens.length === 0) return 0;
  const fields = buildFields(app);
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    for (const field of fields) {
      if (field.text === token) {
        best = Math.max(best, field.weight + 40);
      } else if (field.text.startsWith(token)) {
        best = Math.max(best, field.weight + 20);
      } else if (field.text.includes(token)) {
        best = Math.max(best, field.weight);
      } else if (field.weight >= 52 && field.text.split(' ').some((word) => word.startsWith(token))) {
        best = Math.max(best, field.weight - 6);
      }
    }
    if (best === 0) return 0;
    total += best;
  }
  return total;
}

export function isPublishedStatus(status: string): boolean {
  return status === 'published';
}
