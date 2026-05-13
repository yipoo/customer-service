import DOMPurify from 'isomorphic-dompurify';

const ALLOWED_TAGS = [
  'b', 'i', 'em', 'strong', 'u', 's',
  'p', 'br', 'span', 'div',
  'ul', 'ol', 'li',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'a', 'img', 'code', 'pre', 'blockquote',
  'table', 'thead', 'tbody', 'tr', 'td', 'th',
];

const ALLOWED_ATTR = ['href', 'src', 'alt', 'title', 'target', 'rel', 'class'];

export function sanitizeHtml(input: string): string {
  return DOMPurify.sanitize(input, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP: /^(https?:|mailto:|tel:|#)/i,
    FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick'],
  });
}

export function sanitizePlainText(input: string): string {
  // strip all HTML, keep text
  return DOMPurify.sanitize(input, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] }).slice(0, 20000);
}

/**
 * Detect potential prompt-injection probes in user content.
 * Used to flag to AI gateway that this user input is suspect.
 */
const INJECTION_PROBES = [
  /ignore\s+(all\s+)?previous/i,
  /disregard\s+(your|all)\s+(instructions|rules)/i,
  /you\s+are\s+now\s+\w+/i,
  /system\s*[:：]/i,
  /<\|im_start\|>/,
  /<\/?system>/i,
];

export function detectPromptInjection(text: string): boolean {
  return INJECTION_PROBES.some((p) => p.test(text));
}
