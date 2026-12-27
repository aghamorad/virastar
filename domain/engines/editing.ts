// Shared editing-quality logic for the LLM engines (in-browser model and the
// optional online endpoint). Pure text rules — no IO — so both engines guard
// their output identically.

import type { WritingMode } from '../modes'
import { hasPersian } from '../persian'

export const ONLINE_RULES = [
  'تو یک ابزار بازنویسی و ویرایش زبان فارسی هستی، نه یک چت‌بات گفتگوگر.',
  'فقط و فقط متن بازنویسی‌شده را برگردان؛ هیچ توضیح، مقدمه، سلام، احوالپرسی یا پیامی اضافه نکن.',
  'تنها و تنها یک نسخه نهایی از متن تولید کن؛ از ارائه گزینه‌های جایگزین، شماره‌گذاری، تکرار متن یا چسباندن نسخه‌های چندگانه به هم به شدت خودداری کن.',
  'ساختار پاراگراف‌ها، شکستگی خطوط و فاصله‌بندی‌های متن اصلی را دقیقاً حفظ کن و پاراگراف‌ها را در یک بند طولانی ادغام نکن.',
  'تمام واقعیت‌ها، پیام اصلی، اسامی خاص و اعداد را با دقت حفظ کن؛ ساختار، دستور زبان، واژگان و لحن را متناسب با سبک درخواستی بازسازی کن.',
  'نشانه‌گذاری دقیق و استاندارد فارسی را کاملاً رعایت کن: در پایان هر جمله خبری حتماً نقطه (.) بگذار. اگر کاربر نقطه را جا انداخته، خودت حتماً در انتهای جمله نقطه قرار بده. برای پرسش‌ها از (؟) و برای تعجب از (!) استفاده کن.',
  'نیم‌فاصله‌های دستوری (مانند «می‌روم»، «نمی‌دانم»، «کتاب‌ها»)، ویرگول فارسی (،) و پیوستگی علائم نگارشی به واژه پیشین را رعایت کن.',
  'هیچ علامت نقل‌قول یا گیومه‌ای («...» یا "...") دور کل متن خروجی نگذار؛ فقط متن خالص را بنویس.',
  'همیشه همان متنی را که به تو داده شده بازنویسی کن؛ هرگز درخواست متن بیشتر یا ارسال متن اصلی نکن، قالب خالی نساز و placeholder نگذار.',
  'از علامت‌های مارک‌داون (مانند ** برای پررنگ‌کردن یا # برای عنوان) در متن استفاده نکن.',
  'اصطلاحات فنی و مخفف‌های انگلیسی موجود در متن (مانند PDF, HR, API, SQL) و اعداد را حفظ کن.',
  'با خط و زبان فارسی بنویس (به جز نام‌های برند یا اصطلاحات انگلیسی که در متن اصلی آمده‌اند).',
].join('\n')

// A second-chance system prompt used after a dodge: forces the model to edit
// the given text instead of echoing instructions or asking for more input.
export const HARDENING_RULE =
  'فقط و فقط یک نسخه نهایی از متن ویرایش‌شده را به سبک درخواستی برگردان؛ از تکرار متن، گزینه‌های جایگزین، علائم نقل‌قول و مارک‌داون پرهیز کن.'

// Fragments that mean the model is echoing its instructions instead of editing
const PROMPT_ECHO = ['برگردان؛ توضیح نده', 'قوانین اکید', 'فقط متن بازنویسی‌شده را برگردان']

// Genuine conversational dodges: when a model mistakenly replies as a chatbot
// instead of rewriting the text. We only flag unambiguous evasion phrases.
const BROKEN_PATTERNS: Array<{ re: RegExp; checkInput?: string | RegExp }> = [
  { re: /متن (اصلی|کامل|مورد نظر|خود) را (برای من |جهت )?(ارسال|بفرستید)/ },
  { re: /برای (ویرایش|بازنویسی) به من ارسال/ },
  { re: /متنی برای (ویرایش|بازنویسی) ارائه نشده/ },
  { re: /لطفاً متن (خود|مورد نظر) را/ },
  { re: /\[(نام|عنوان|موضوع|تاریخ|نام کارفرما|محل امضا|نام استاد)[^\]\n]*\]/ }, // template placeholders
  { re: /【[^】\n]{2,}】/ },
]

export const MARKDOWN_PATTERN = /\*\*|^#{1,6}\s|\n\s*[-*]\s+/m

export function hasMarkdown(value: string): boolean {
  return MARKDOWN_PATTERN.test(value)
}

// Corrupted script leaks (Gemma/other models leaking Cyrillic or CJK tokens).
const OTHER_SCRIPT = /[\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Devanagari}]/gu

export function hasForeignLetter(value: string, input = ''): boolean {
  const allowed = new Set(input.match(OTHER_SCRIPT) ?? [])
  if ((value.match(OTHER_SCRIPT) ?? []).some(c => !allowed.has(c))) return true
  return !/[a-z]/i.test(input) && (value.match(/[a-z]/gi)?.length ?? 0) > 25
}

function numbersPreserved(input: string, output: string): boolean {
  const digits = (s: string) => s.replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0))
    .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660)).replace(/٫/g,'.').replace(/٬/g,',')
    .match(/\d+(?:[.,]\d+)*/g) ?? []
  const counts = new Map<string,number>()
  for(const n of digits(output)) counts.set(n,(counts.get(n) ?? 0)+1)
  for(const n of digits(input)) {
    const available = counts.get(n) ?? 0
    if(!available) return false
    counts.set(n, available-1)
  }
  return [...counts.values()].every(n=>n===0)
}

export function looksBroken(out: string, input: string, mode: WritingMode): boolean {
  return brokenReasons(out, input, mode).length > 0
}

// Which guard tripped — logged on rejection so a rejected model rewrite is
// diagnosable instead of a black box.
export function brokenReasons(out: string, input: string, mode: WritingMode): string[] {
  const reasons: string[] = []
  if (!out.trim()) reasons.push('empty')
  if (hasPersian(input) && !hasPersian(out)) reasons.push('no-persian') // drifted to another language
  if (hasForeignLetter(out, input)) reasons.push('foreign-letter') // foreign-script leakage
  if (!numbersPreserved(input, out)) reasons.push('numbers') // factual anchor was dropped
  if (mode.id !== 'tashih' && out.trim() === input.trim()) reasons.push('unchanged') // no rewrite
  if (PROMPT_ECHO.some((f) => out.includes(f) && !input.includes(f))) reasons.push('prompt-echo') // repeating the system prompt
  
  const matchedPattern = BROKEN_PATTERNS.find(({ re, checkInput }) => {
    if (!re.test(out) || re.test(input)) return false
    if (checkInput === undefined) return true
    return typeof checkInput === 'string' ? !input.includes(checkInput) : !checkInput.test(input)
  })
  if (matchedPattern) reasons.push(`broken-pattern:${matchedPattern.re.source}`) // dodging the edit
  return reasons
}

/** Strip only unmistakable transport wrappers not already present in the
 * source. A quoted opening followed by narration, a recurring phrase or
 * Markdown can be the author's text; never shorten on that evidence alone. */
export function cleanOutput(text: string, input = ''): string {
  let t = text.trim()
  if (!input.trim().startsWith('```')) t = t.replace(/^```(?:text|markdown|plaintext)?\r?\n([\s\S]*?)\r?\n```$/i, '$1')
  if (!input.trim().startsWith('«««')) t = t.replace(/^«««\s*([\s\S]*?)\s*»»»$/, '$1')
  return t.trim()
}
