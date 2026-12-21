import type { BirdSpecies } from '../data/species';
import type { SightingRecord } from '../lib/types';
import BirdMap from '../components/BirdMap';

interface MapFocus {
  province: string;
  city: string;
  nonce: number;
}

interface MapPageProps {
  records: SightingRecord[];
  speciesById: Map<string, BirdSpecies>;
  onOpenSighting: (id: string) => void;
  focusRequest?: MapFocus | null;
}

export default function MapPage({ records, speciesById, onOpenSighting, focusRequest }: MapPageProps) {
  return (
    <div className="subpage map-page">
      <BirdMap
        records={records}
        speciesById={speciesById}
        onOpenSighting={onOpenSighting}
        focusRequest={focusRequest}
      />
    </div>
  );
}
