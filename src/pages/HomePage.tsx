import { Fragment, type ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, BookOpen, Feather, MapPin } from 'lucide-react';
import type { BirdSpecies } from '../data/species';
import { cx } from '../lib/format';
import { Link } from '../lib/router';
import {
  getPhotoUrls,
  type HomeSettings,
  type SightingRecord,
  type SpeciesWithSightings,
} from '../lib/types';
import type {
  HomeOverviewBlock,
  HomeQuickLinksBlock,
  HomeRecentBlock,
  SiteConfig,
} from '../lib/siteConfig';
import Hero, { type HeroSlide } from '../components/Hero';
import Marquee from '../components/Marquee';

interface HomeStats {
  species: number;
  cities: number;
}

interface HomePageProps {
  heroRecord: SightingRecord;
  heroSpecies: BirdSpecies;
  /** Editable hero slideshow order; the first slide is the current hero. */
  heroSlides?: SightingRecord[];
  speciesById?: Map<string, BirdSpecies>;
  siteConfig: SiteConfig;
  settings: HomeSettings;
  stats: HomeStats;
  collectedSpecies: SpeciesWithSightings[];
  recentSpecies: SpeciesWithSightings[];
  isAdmin: boolean;
  onOpenSighting: (id: string) => void;
  onOpenHeroSettings: () => void;
  onAdd: () => void;
}

type HomeContentBlock = HomeOverviewBlock | HomeRecentBlock | HomeQuickLinksBlock;
type HomeGroup =
  | { kind: 'hero' }
  | { kind: 'marquee' }
  | { kind: 'content'; blocks: HomeContentBlock[] };

const QUICK_LINK_ICONS: Record<string, typeof BookOpen> = {
  '/atlas': BookOpen,
  '/map': MapPin,
  '/about': Feather,
};

/** Section headings: `\n` splits lines; the last line gets the brand red dot. */
function TitleLines({ text }: { text: string }) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;
  const lastIndex = lines.length - 1;
  const lastLine = lines[lastIndex].replace(/[.。]+$/, '');
  return (
    <>
      {lines.map((line, index) => (
        <Fragment key={`${index}-${line}`}>
          {index > 0 && <br />}
          {index === lastIndex ? lastLine : line}
          {index === lastIndex && <span className="title-dot">.</span>}
        </Fragment>
      ))}
    </>
  );
}

function RecentBlock({
  block,
  recentSpecies,
}: {
  block: HomeRecentBlock;
  recentSpecies: SpeciesWithSightings[];
}) {
  const items = recentSpecies.slice(0, block.count);
  return (
    <div className="recent-block">
      <div className="recent-head">
        <h3>{block.title}</h3>
        <Link to="/atlas" className="text-link">
          全部图鉴
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
      <div className="recent-grid">
        {items.map((bird) => {
          const latest = bird.sightings[0];
          const urls = latest ? getPhotoUrls(latest) : { full: '', thumb: '' };
          return (
            <Link key={bird.id} to={`/species/${bird.id}`} className="recent-item">
              <span className="recent-thumb">
                {urls.thumb ? (
                  <img
                    src={urls.thumb}
                    srcSet={urls.srcSet}
                    sizes="(max-width: 700px) 45vw, 140px"
                    alt={`${bird.name}，${bird.englishName}`}
                    style={{ objectPosition: latest?.cropPosition ?? '50% 50%' }}
                    loading="lazy"
                  />
                ) : (
                  <span className="recent-thumb-empty" aria-hidden="true">
                    {bird.name.slice(0, 1)}
                  </span>
                )}
              </span>
              <span className="recent-copy">
                <strong>{bird.name}</strong>
                <em>{bird.englishName}</em>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function OverviewBlock({
  block,
  stats,
  recentBlock,
  recentSpecies,
}: {
  block: HomeOverviewBlock;
  stats: HomeStats;
  recentBlock: HomeRecentBlock | null;
  recentSpecies: SpeciesWithSightings[];
}) {
  const species = Math.max(stats.species, 0);
  const cities = Math.max(stats.cities, 0);
  const eyebrow = block.eyebrow.trim();
  const description = block.description.replace(/\s*\r?\n\s*/g, ' ').trim();
  return (
    <>
      <div className="section-heading overview-heading">
        <div>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h2 id="overview-title" className="section-title">
            <TitleLines text={block.title} />
          </h2>
        </div>
        {description && <p className="section-desc">{description}</p>}
      </div>

      <div className={cx('overview-grid', !recentBlock && 'overview-grid--single')}>
        <article className="collection-card">
          <div className="collection-count">
            <strong>{species}</strong>
            <span>已记录物种</span>
          </div>
          <Link to="/map" className="collection-cities">
            走过 {cities} 座城市
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
          <Link to="/atlas" className="btn btn-dark btn-sm collection-link">
            翻阅完整图鉴
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </article>

        {recentBlock && <RecentBlock block={recentBlock} recentSpecies={recentSpecies} />}
      </div>
    </>
  );
}

function QuickLinksBlock({ block }: { block: HomeQuickLinksBlock }) {
  return (
    <div className="quick-links">
      {block.items.map((item) => {
        const Icon = QUICK_LINK_ICONS[item.to] ?? Feather;
        return (
          <Link key={item.to} to={item.to} className="quick-link">
            <span className="quick-link-icon" aria-hidden="true">
              <Icon size={20} strokeWidth={1.7} />
            </span>
            <span className="quick-link-copy">
              <strong>{item.title}</strong>
              {item.text.trim() !== '' && <p>{item.text}</p>}
            </span>
            <ArrowUpRight className="quick-link-arrow" size={18} aria-hidden="true" />
          </Link>
        );
      })}
    </div>
  );
}

export default function HomePage({
  heroRecord,
  heroSpecies,
  heroSlides,
  speciesById,
  siteConfig,
  settings,
  stats,
  collectedSpecies,
  recentSpecies,
  isAdmin,
  onOpenSighting,
  onOpenHeroSettings,
  onAdd,
}: HomePageProps) {
  const slideRecords = heroSlides && heroSlides.length > 0 ? heroSlides : [heroRecord];
  const slides: HeroSlide[] = [];
  for (const record of slideRecords) {
    const species =
      speciesById?.get(record.speciesId) ?? (record.id === heroRecord.id ? heroSpecies : undefined);
    if (species) slides.push({ record, species });
  }
  if (slides.length === 0) slides.push({ record: heroRecord, species: heroSpecies });

  const enabledBlocks = siteConfig.pages.home.blocks.filter((block) => block.enabled);
  const groups: HomeGroup[] = [];
  for (const block of enabledBlocks) {
    if (block.id === 'hero') {
      groups.push({ kind: 'hero' });
    } else if (block.id === 'marquee') {
      groups.push({ kind: 'marquee' });
    } else {
      const previous = groups[groups.length - 1];
      if (previous && previous.kind === 'content') previous.blocks.push(block);
      else groups.push({ kind: 'content', blocks: [block] });
    }
  }
  return (
    <>
      {groups.map((group, groupIndex) => {
        if (group.kind === 'hero') {
          return (
            <Hero
              key="hero"
              slides={slides}
              settings={settings}
              stats={stats}
              isAdmin={isAdmin}
              onOpenSighting={onOpenSighting}
              onOpenHeroSettings={onOpenHeroSettings}
              onAdd={isAdmin ? onAdd : undefined}
            />
          );
        }
        if (group.kind === 'marquee') {
          return <Marquee key="marquee" species={collectedSpecies} />;
        }

        const nodes: ReactNode[] = [];
        const groupHasOverview = group.blocks.some((block) => block.id === 'overview');
        let index = 0;
        while (index < group.blocks.length) {
          const block = group.blocks[index];
          if (block.id === 'overview') {
            const next = group.blocks[index + 1];
            const pairedRecent = next && next.id === 'recent' ? next : null;
            nodes.push(
              <OverviewBlock
                key={`overview-${index}`}
                block={block}
                stats={stats}
                recentBlock={pairedRecent}
                recentSpecies={recentSpecies}
              />,
            );
            index += pairedRecent ? 2 : 1;
            continue;
          }
          if (block.id === 'recent') {
            nodes.push(
              <div key={`recent-${index}`} className="overview-grid overview-grid--single">
                <RecentBlock block={block} recentSpecies={recentSpecies} />
              </div>,
            );
            index += 1;
            continue;
          }
          nodes.push(<QuickLinksBlock key={`quickLinks-${index}`} block={block} />);
          index += 1;
        }

        return (
          <section
            key={`content-${groupIndex}`}
            className="home-overview"
            aria-labelledby={groupHasOverview ? 'overview-title' : undefined}
            aria-label={groupHasOverview ? undefined : '图鉴内容'}
          >
            <div className="container">{nodes}</div>
          </section>
        );
      })}
    </>
  );
}
