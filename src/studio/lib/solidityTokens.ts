/**
 * A small Solidity tokenizer for read-only excerpts (guides, cards). It
 * colours comments, strings, numbers, keywords and types line by line; block
 * comments that span lines carry their state forward. The editor itself uses
 * Monaco's grammar.
 */

export type TokenKind = 'comment' | 'string' | 'number' | 'keyword' | 'type' | 'plain';

export interface Token {
  kind: TokenKind;
  text: string;
}

const KEYWORDS = new Set(
  (
    'pragma import contract interface library abstract is using for function modifier event error struct enum mapping ' +
    'public private internal external view pure payable virtual override constant immutable returns return if else ' +
    'while do break continue emit revert require assert new delete memory storage calldata indexed constructor ' +
    'receive fallback unchecked try catch assembly type this super true false'
  ).split(' ')
);

const TYPE = /^(?:u?int\d*|bytes\d*|address|bool|string)$/;
const WORD = /^[A-Za-z_$][\w$]*/;
const NUMBER = /^(?:0x[0-9a-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:e\d+)?)/;

export function tokenizeLines(source: string): Token[][] {
  const out: Token[][] = [];
  let inBlock = false;
  for (const line of source.split('\n')) {
    const tokens: Token[] = [];
    let i = 0;
    let plain = '';
    const flush = () => {
      if (plain) tokens.push({ kind: 'plain', text: plain });
      plain = '';
    };
    while (i < line.length) {
      const rest = line.slice(i);
      if (inBlock) {
        const close = rest.indexOf('*/');
        const end = close < 0 ? rest.length : close + 2;
        flush();
        tokens.push({ kind: 'comment', text: rest.slice(0, end) });
        i += end;
        if (close >= 0) inBlock = false;
        continue;
      }
      if (rest.startsWith('//')) {
        flush();
        tokens.push({ kind: 'comment', text: rest });
        break;
      }
      if (rest.startsWith('/*')) {
        const close = rest.indexOf('*/', 2);
        const end = close < 0 ? rest.length : close + 2;
        flush();
        tokens.push({ kind: 'comment', text: rest.slice(0, end) });
        i += end;
        inBlock = close < 0;
        continue;
      }
      const ch = rest[0];
      if (ch === '"' || ch === "'") {
        let j = 1;
        while (j < rest.length && rest[j] !== ch) j += rest[j] === '\\' ? 2 : 1;
        flush();
        tokens.push({ kind: 'string', text: rest.slice(0, j + 1) });
        i += j + 1;
        continue;
      }
      const word = rest.match(WORD);
      if (word) {
        const w = word[0];
        if (KEYWORDS.has(w)) {
          flush();
          tokens.push({ kind: 'keyword', text: w });
        } else if (TYPE.test(w) || /^[A-Z]/.test(w)) {
          flush();
          tokens.push({ kind: 'type', text: w });
        } else {
          plain += w;
        }
        i += w.length;
        continue;
      }
      const num = /[\w$]/.test(line[i - 1] ?? '') ? null : rest.match(NUMBER);
      if (num) {
        flush();
        tokens.push({ kind: 'number', text: num[0] });
        i += num[0].length;
        continue;
      }
      plain += ch;
      i += 1;
    }
    flush();
    out.push(tokens);
  }
  return out;
}

export const TOKEN_CLASS: Record<TokenKind, string> = {
  comment: 'text-s-faint italic',
  string: 'text-s-ok',
  number: 'text-s-warn',
  keyword: 'text-s-accent',
  type: 'text-sky-600 dark:text-sky-300',
  plain: '',
};
