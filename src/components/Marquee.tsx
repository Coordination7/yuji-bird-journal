import type { BirdSpecies } from '../data/species';

export default function Marquee({ species }: { species: BirdSpecies[] }) {
  const items = species.length
    ? species
    : [
        {
          id: 'placeholder',
          name: '普通翠鸟',
          englishName: '',
          latinName: 'Alcedo atthis',
        } as BirdSpecies,
      ];
  const row = (hidden: boolean) => (
    <div className="marquee-row" aria-hidden={hidden || undefined}>
      {items.map((bird) => (
        <span className="marquee-item" key={`${hidden ? 'b' : 'a'}-${bird.id}`}>
          <span className="marquee-cn">{bird.name}</span>
          <i aria-hidden="true" />
          <em>{bird.latinName}</em>
        </span>
      ))}
    </div>
  );

  return (
    <div className="marquee" role="presentation">
      <div className="marquee-track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
