/** English-first category label with a safe fallback to the stored Arabic name. */
export function categoryLabel(nameAr: string | null | undefined, nameEn: string | null | undefined): string {
  return nameEn?.trim() || nameAr?.trim() || 'Other';
}
