import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeArabic, scoreSearchApp, tokenize, type SearchableApp } from '../src/shared/search';

describe('normalizeArabic', () => {
  it('removes tashkeel and tatweel', () => {
    assert.equal(normalizeArabic('مُفَكِّرَة لــــودا'), 'مفكره لودا');
  });

  it('unifies alef variants, hamza seats, ta marbuta and alef maksura', () => {
    assert.equal(normalizeArabic('أإآٱ'), 'اااا');
    assert.equal(normalizeArabic('مدرسة'), 'مدرسه');
    assert.equal(normalizeArabic('مستشفى'), 'مستشفي');
    assert.equal(normalizeArabic('رؤية'), 'رويه');
    assert.equal(normalizeArabic('مسؤول'), 'مسوول');
  });

  it('lowercases Latin text and collapses whitespace', () => {
    assert.equal(normalizeArabic('  LODA   Store  '), 'loda store');
  });

  it('handles empty or non-string input safely', () => {
    assert.equal(normalizeArabic(null), '');
    assert.equal(normalizeArabic(undefined), '');
    assert.equal(normalizeArabic(123), '123');
  });
});

describe('tokenize', () => {
  it('splits, normalizes and deduplicates tokens', () => {
    assert.deepEqual(tokenize('  تطبيقات  تطبيقات loda '), ['تطبيقات', 'loda']);
    assert.deepEqual(tokenize(''), []);
  });
});

const app: SearchableApp = {
  name: 'مفكرة لودا',
  nameEn: 'Loda Notes',
  developerName: 'فريق لودا',
  subtitle: 'تدوين ملاحظاتك بسرعة',
  description: 'تطبيق عربي لتدوين الملاحظات ومزامنتها بأمان.',
  bundleId: 'com.loda.notes',
  categoryNameAr: 'أدوات مساعدة',
  categoryNameEn: 'Utilities',
};

describe('scoreSearchApp', () => {
  it('returns 0 when there are no tokens', () => {
    assert.equal(scoreSearchApp(app, []), 0);
  });

  it('matches normalized Arabic queries against names', () => {
    assert.ok(scoreSearchApp(app, tokenize('مفكّرة')) > 0);
  });

  it('matches by bundle id and English name', () => {
    assert.ok(scoreSearchApp(app, tokenize('loda notes')) > 0);
    assert.ok(scoreSearchApp(app, tokenize('com.loda.notes')) > 0);
  });

  it('requires every token to match some field', () => {
    assert.equal(scoreSearchApp(app, tokenize('مفكره لايوجد')), 0);
  });

  it('ranks name matches higher than description matches', () => {
    const nameScore = scoreSearchApp(app, tokenize('مفكره'));
    const descriptionScore = scoreSearchApp(app, tokenize('مزامنتها'));
    assert.ok(nameScore > descriptionScore);
  });
});
