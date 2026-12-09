import { Check, Circle } from 'lucide-react';
import type { CredentialComplexityRules } from '@mumtaz/contracts';
import { cn } from '../../lib/cn';

/**
 * Daftar syarat kredensial pribadi di atas input (tidak tertutup keyboard HP)
 * dengan tinggi stabil agar tata letak tidak bergeser saat mengetik.
 */
export function CredentialRulesList({
  id,
  rules,
  minLength,
}: {
  id: string;
  rules: CredentialComplexityRules;
  minLength: number;
}) {
  const items = [
    { key: 'len', met: rules.minLength, label: `Minimal ${minLength} karakter (disarankan 6 sampai 8+ karakter)` },
    { key: 'upper', met: rules.hasUppercase, label: 'Minimal 1 huruf besar (A-Z)' },
    { key: 'digit', met: rules.hasDigit, label: 'Minimal 1 angka (0-9)' },
    { key: 'symbol', met: rules.hasSymbol, label: 'Minimal 1 simbol (mis. @, #, !, $, _, .)' },
    { key: 'space', met: rules.noWhitespace, label: 'Tanpa spasi' },
  ];

  return (
    <ul id={id} className="flex flex-col gap-1 rounded-lg border border-border/80 bg-surface-muted/50 px-3 py-2.5 text-meta">
      {items.map((item) => (
        <li
          key={item.key}
          className={cn(
            'flex items-center gap-2 transition-colors duration-150 motion-reduce:transition-none',
            item.met ? 'font-medium text-success-strong' : 'text-muted',
          )}
        >
          {item.met ? (
            <Check aria-hidden="true" strokeWidth={2.25} className="size-3.5 shrink-0" />
          ) : (
            <Circle aria-hidden="true" strokeWidth={1.85} className="size-3.5 shrink-0 opacity-70" />
          )}
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}
