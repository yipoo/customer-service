import { maskSensitive } from '@cs/shared-db';

const DEFAULT_DENY_PATTERNS = [
  /\bdrop\s+table\b/i,
  /\bdelete\s+from\b/i,
  /\binsert\s+into\b/i,
  /\bupdate\s+\w+\s+set\b/i,
  /\balter\s+table\b/i,
  /\btruncate\b/i,
  /\bcreate\s+(table|database|user)\b/i,
  /\bgrant\b/i,
  /\brevoke\b/i,
  /;\s*\w/, // multi-statement
  /\b(pg_sleep|xp_cmdshell|exec\s*\()\b/i,
];

const SENSITIVE_TABLES = ['audit_logs', 'sessions', 'api_keys', 'platform_admins'];
const SENSITIVE_COLUMNS = ['password_hash', 'totp_secret', 'backup_codes', 'credentials_encrypted', 'content_encrypted'];

/**
 * Validate that NL→SQL output is read-only and constrained to the tenant.
 * Returns sanitized SQL (with hard LIMIT 1000) or throws.
 */
export function sanitizeNlSql(sql: string, organizationId: string): string {
  const s = sql.trim().replace(/;+\s*$/, '');
  for (const p of DEFAULT_DENY_PATTERNS) {
    if (p.test(s)) throw new Error(`SQL denied by safety policy: ${p}`);
  }
  const lower = s.toLowerCase();
  if (!lower.startsWith('select') && !lower.startsWith('with')) {
    throw new Error('Only SELECT/CTE statements allowed');
  }
  for (const t of SENSITIVE_TABLES) {
    if (new RegExp(`\\b${t}\\b`, 'i').test(s)) throw new Error(`Forbidden table: ${t}`);
  }
  for (const c of SENSITIVE_COLUMNS) {
    if (new RegExp(`\\b${c}\\b`, 'i').test(s)) throw new Error(`Forbidden column: ${c}`);
  }
  if (!new RegExp(`organization_id\\s*=\\s*'${organizationId}'`, 'i').test(s)) {
    throw new Error('Missing tenant filter');
  }
  if (!/\blimit\s+\d+/i.test(s)) {
    return `${s} LIMIT 1000`;
  }
  return s;
}

/**
 * Mask PII before sending to AI providers.
 */
export function sanitizeAiInput(text: string): string {
  return maskSensitive(text);
}

/**
 * Detect canned-AI-isms in bot output. Returns list of patterns triggered.
 */
const AI_TALK_PATTERNS = [
  /我是您的智能助手/,
  /作为(?:一个)?(?:智能)?(?:AI|人工智能|大模型|助手|机器人)/,
  /感谢您的咨询/,
  /请问还有什么(?:我)?可以帮您的吗/,
  /很高兴为您服务/,
  /我已收到您的(?:消息|信息)/,
];

export function detectAITalk(text: string): string[] {
  return AI_TALK_PATTERNS.filter((p) => p.test(text)).map((p) => p.source);
}

/**
 * Compute "burstiness" - how varied sentence lengths are. Higher = more human-like.
 */
export function burstinessScore(text: string): number {
  const sentences = text.split(/[。！？!?.]/).filter((s) => s.trim().length > 0);
  if (sentences.length < 2) return 0;
  const lens = sentences.map((s) => s.length);
  const avg = lens.reduce((a, b) => a + b, 0) / lens.length;
  const variance = lens.reduce((acc, l) => acc + (l - avg) ** 2, 0) / lens.length;
  return Math.min(100, Math.sqrt(variance) * 5);
}
