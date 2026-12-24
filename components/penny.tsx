/**
 * Penny, the marmalade cat who sits on the tab. Drawn for payshare.
 * She lies along y = 120 of a 240-wide box with her paws over the edge, so put her right on top of a card.
 */
export type Mood = 'asleep' | 'staring' | 'pleased' | 'hello';

const COAT = '#FF9F2E', STRIPE = '#D9700B', INK = '#1D1B16', CREAM = '#FFF3E0';

export function Penny({ mood, className = '', title, ground = false }: { mood: Mood; className?: string; title?: string; ground?: boolean }) {
  return (
    <svg viewBox="0 0 240 146" className={className} style={{ overflow: 'visible' }} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      {ground && <path d="M-16 120h278" stroke={INK} strokeWidth="3" strokeLinecap="round" />}
      <g className="penny-tail">
        <path d="M203 108c26-2 33 14 27 28-3 8-11 10-15 5" fill="none" stroke={COAT} strokeWidth="15" strokeLinecap="round" />
        <path d="M229 137c-3 7-10 9-14 4" fill="none" stroke={STRIPE} strokeWidth="15" strokeLinecap="round" />
      </g>
      <g className="penny-body">
        <path d="M58 120c-4-40 30-66 78-66 50 0 84 26 84 58 0 5-3 8-8 8z" fill={COAT} />
        <g fill="none" stroke={STRIPE} strokeWidth="9" strokeLinecap="round">
          <path d="M141 56c5 9 6 18 3 27" /><path d="M165 60c6 9 8 18 5 28" /><path d="M188 71c5 7 7 15 5 23" />
        </g>
      </g>
      <path d="M176 120c0-20 12-29 27-26 12 3 18 14 17 26z" fill={COAT} />
      <path d="M177 112c2-13 11-20 23-19" fill="none" stroke={STRIPE} strokeWidth="3" strokeLinecap="round" />
      <Head mood={mood} />
      {/* paws over the edge */}
      <g>
        <path d="M46 112h24v16a12 12 0 0 1-24 0z" fill={CREAM} /><path d="M88 112h24v16a12 12 0 0 1-24 0z" fill={CREAM} />
        <path d="M54 131v6M62 131v6M96 131v6M104 131v6" stroke={INK} strokeOpacity=".35" strokeWidth="2" strokeLinecap="round" />
      </g>
      {mood === 'pleased' && (
        <g>
          <circle cx="134" cy="107" r="13" fill="#fff" stroke={INK} strokeWidth="3" />
          <path d="M138 102.500a6 6 0 1 0 0 9M134.500 98.500v17" fill="none" stroke={INK} strokeWidth="2.600" strokeLinecap="round" />
        </g>
      )}
      {mood === 'asleep' && (
        <g fill="none" stroke={INK} strokeWidth="3.200" strokeLinecap="round" strokeLinejoin="round">
          <path d="M136 34h10l-10 12h10" /><path d="M155 14h13l-13 15h13" />
        </g>
      )}
    </svg>
  );
}

function Head({ mood }: { mood: Mood }) {
  return (
    <g transform={mood === 'asleep' ? 'rotate(-6 79 84) translate(0 6)' : undefined}>
      <path d="M42 62 41 27c0-5 5-6 8-3l22 19zM116 62l1-35c0-5-5-6-8-3L87 43z" fill={COAT} stroke={COAT} strokeWidth="6" strokeLinejoin="round" />
      <path d="M48 47V34l12 11zM110 47V34L98 45z" fill={STRIPE} stroke={STRIPE} strokeWidth="3" strokeLinejoin="round" />
      <path d="M79 38c29 0 46 18 46 42 0 23-20 36-46 36s-46-13-46-36c0-24 17-42 46-42z" fill={COAT} />
      <g fill="none" stroke={STRIPE} strokeWidth="6" strokeLinecap="round">
        <path d="M79 42v13M66 44l2 9M92 44l-2 9" /><path d="M36 78l9 2M37 91l9-1M122 78l-9 2M121 91l-9-1" />
      </g>
      <path d="M79 88c9 0 20 4 20 13s-9 13-20 13-20-4-20-13 11-13 20-13z" fill={CREAM} />
      <path d="M74 90h10c1 0 2 1 1 2l-5 5c-1 1-1 1-2 0l-5-5c-1-1 0-2 1-2z" fill={INK} />
      <path d="M79 97v4c0 4-7 5-9 2M79 101c0 4 7 5 9 2" fill="none" stroke={INK} strokeWidth="2.600" strokeLinecap="round" />
      <path d="M50 97l-22-3M50 103l-21 4M108 97l22-3M108 103l21 4" stroke={INK} strokeOpacity=".45" strokeWidth="1.800" strokeLinecap="round" />
      {mood === 'asleep' && <path d="M52 78c4 5 11 5 15 0M91 78c4 5 11 5 15 0" fill="none" stroke={INK} strokeWidth="3.600" strokeLinecap="round" />}
      {mood === 'pleased' && <path d="M52 81c4-7 11-7 15 0M91 81c4-7 11-7 15 0" fill="none" stroke={INK} strokeWidth="3.600" strokeLinecap="round" />}
      {mood === 'hello' && (
        <g className="penny-eyes">
          <ellipse cx="60" cy="76" rx="7" ry="8.500" fill={INK} /><ellipse cx="98" cy="76" rx="7" ry="8.500" fill={INK} />
          <circle cx="62.500" cy="73" r="2.400" fill="#fff" /><circle cx="100.500" cy="73" r="2.400" fill="#fff" />
        </g>
      )}
      {mood === 'staring' && (
        <g>
          <g className="penny-eyes">
            <path d="M50 73h20c0 8-4 13-10 13s-10-5-10-13zM88 73h20c0 8-4 13-10 13s-10-5-10-13z" fill="#fff" />
            <path d="M56 73h9c0 6-1 10-4.500 10S56 79 56 73zM94 73h9c0 6-1 10-4.500 10S94 79 94 73z" fill={INK} />
          </g>
          <path d="M48 73h24M86 73h24" stroke={INK} strokeWidth="3.800" strokeLinecap="round" />
        </g>
      )}
    </g>
  );
}
