import { ArrowRight, ArrowUpRight, BookOpen, Feather, MapPin } from 'lucide-react';
import type { BirdSpecies } from '../data/species';
import { Link } from '../lib/router';
import { getPhotoUrls, type HomeSettings, type SightingRecord, type SpeciesWithSightings } from '../lib/types';
import Hero from '../components/Hero';
import Marquee from '../components/Marquee';

interface HomePageProps {
  heroRecord: SightingRecord;
  heroSpecies: BirdSpecies;
  settings: HomeSettings;
  stats: { species: number; catalogTotal: number; sightings: number; cities: number; groups: number };
  collectedSpecies: SpeciesWithSightings[];
  recentSpecies: SpeciesWithSightings[];
  isAdmin: boolean;
  onOpenSighting: (id: string) => void;
  onOpenHeroSettings: () => void;
  onAdd: () => void;
}

const QUICK_LINKS = [
  {
    to: '/atlas',
    icon: BookOpen,
    title: '飞羽图鉴',
    text: '按生态类群归纳的鸟种档案，已收录与待收集一目了然。',
  },
  {
    to: '/map',
    icon: MapPin,
    title: '观测足迹',
    text: '每一张照片的地点汇成地图上的圆点，看看在哪些城市遇见过它们。',
  },
  {
    to: '/about',
    icon: Feather,
    title: '关于这本图鉴',
    text: '野外原则、随身器材，以及这本图鉴是怎么被整理出来的。',
  },
];

export default function HomePage({
  heroRecord,
  heroSpecies,
  settings,
  stats,
  collectedSpecies,
  recentSpecies,
  isAdmin,
  onOpenSighting,
  onOpenHeroSettings,
  onAdd,
}: HomePageProps) {
  const total = Math.max(stats.catalogTotal, 0);
  const collected = Math.max(stats.species, 0);
  const percent = total > 0 ? Math.min(100, Math.round((collected / total) * 100)) : 0;

  return (
    <>
      <Hero
        heroRecord={heroRecord}
        species={heroSpecies}
        settings={settings}
        stats={stats}
        isAdmin={isAdmin}
        onOpenSighting={onOpenSighting}
        onOpenHeroSettings={onOpenHeroSettings}
        onAdd={isAdmin ? onAdd : undefined}
      />
      <Marquee species={collectedSpecies} />

      <section className="home-overview" aria-labelledby="overview-title">
        <div className="container">
          <div className="section-heading overview-heading">
            <div>
              <span className="eyebrow">
                <i>01</i>
                Collection Overview · 图鉴概览
              </span>
              <h2 id="overview-title" className="section-title">
                把相遇，收进一本图鉴<span className="title-dot">.</span>
              </h2>
            </div>
            <p className="section-desc">
              不必为每张照片写一篇长手记。只要记下鸟种、时间与地点，
              剩下的交给图鉴自动归纳：遇见过谁、在何处、还差哪些待收集。
            </p>
          </div>

          <div className="overview-grid">
            <article className="collection-card">
              <span className="collection-kicker">Atlas progress</span>
              <div className="collection-count">
                <strong>{String(collected).padStart(2, '0')}</strong>
                <span>/ {String(total).padStart(2, '0')} 种已收录</span>
              </div>
              <div
                className="collection-bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={collected}
                aria-label="鸟种收集进度"
              >
                <span style={{ width: `${percent}%` }} />
              </div>
              <p>
                已完成 {percent}% 的收集进度
                {total > collected
                  ? `，还有 ${total - collected} 种在清单里等着与你相遇。`
                  : '，清单上的鸟种已经全部收录。'}
              </p>
              <Link to="/atlas" className="btn btn-dark btn-sm collection-link">
                翻开完整图鉴
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </article>

            <div className="recent-block">
              <div className="recent-head">
                <div>
                  <span className="collection-kicker">Recently collected</span>
                  <h3>最近收录</h3>
                </div>
                <Link to="/atlas" className="text-link">
                  全部图鉴
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              <div className="recent-grid">
                {recentSpecies.slice(0, 4).map((bird) => {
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
                        <small>{bird.sightings.length} 张照片</small>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="quick-links">
            {QUICK_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.to} to={item.to} className="quick-link">
                  <span className="quick-link-icon" aria-hidden="true">
                    <Icon size={20} strokeWidth={1.7} />
                  </span>
                  <span className="quick-link-copy">
                    <strong>{item.title}</strong>
                    <p>{item.text}</p>
                  </span>
                  <ArrowUpRight className="quick-link-arrow" size={18} aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
