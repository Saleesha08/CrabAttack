import { CRAB_NAMES, CrabCharacter, type CrabLook, type CrabMood } from '../components/CrabCharacter/CrabCharacter';

const LOOKS: CrabLook[] = ['golden', 'lucky', 'baby', 'diamond', 'pirate', 'angry', 'king'];
const MOODS: CrabMood[] = ['idle', 'happy', 'attack', 'scared'];

/** Development page (?gallery): every crab in every mood, for checking the artwork. */
export function CrabGallery() {
  return (
    <div style={{ padding: 24, display: 'grid', gridTemplateColumns: `repeat(${MOODS.length + 1}, 180px)`, gap: 16, background: '#f6d68d', minHeight: '100vh' }}>
      <div />
      {MOODS.map((m) => (
        <strong key={m}>{m}</strong>
      ))}
      {LOOKS.map((look) => (
        <div key={look} style={{ display: 'contents' }}>
          <strong style={{ alignSelf: 'center' }}>{CRAB_NAMES[look]}</strong>
          {MOODS.map((mood, i) => (
            <CrabCharacter key={mood} kind={look} mood={mood} size={170} phase={i * 0.7} />
          ))}
        </div>
      ))}
    </div>
  );
}
