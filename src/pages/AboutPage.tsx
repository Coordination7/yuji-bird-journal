import FieldNotes from '../components/FieldNotes';
import type { AboutBlock } from '../lib/siteConfig';

interface AboutPageProps {
  config: { blocks: AboutBlock[] };
}

export default function AboutPage({ config }: AboutPageProps) {
  return (
    <div className="subpage about-page">
      <FieldNotes config={config} />
    </div>
  );
}
