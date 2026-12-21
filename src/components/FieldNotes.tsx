import { Fragment } from 'react';
import { Camera, Eye, Feather, ShieldCheck } from 'lucide-react';
import { cx } from '../lib/format';
import type {
  AboutBlock,
  AboutGearBlock,
  AboutPrinciplesBlock,
  AboutQuoteBlock,
  AboutStoryBlock,
  PrincipleItem,
} from '../lib/siteConfig';

interface FieldNotesProps {
  config: { blocks: AboutBlock[] };
}

const PRINCIPLE_ICONS: Record<PrincipleItem['icon'], typeof Eye> = {
  eye: Eye,
  shield: ShieldCheck,
  camera: Camera,
};

type NotesBlock = Exclude<AboutBlock, AboutQuoteBlock>;
type NotesGroup =
  | { kind: 'notes'; blocks: NotesBlock[] }
  | { kind: 'quote'; block: AboutQuoteBlock };

/** Heading lines: `\n` splits lines; the final line carries the brand red dot. */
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

function StoryCopy({ block }: { block: AboutStoryBlock }) {
  const paragraphs = block.paragraphs.filter((paragraph) => paragraph.trim() !== '');
  return (
    <>
      <span className="eyebrow">
        <i>03</i>
        {block.eyebrow}
      </span>
      <h1 id="notes-title" className="section-title notes-title">
        <TitleLines text={block.title} />
      </h1>
      {block.lead.trim() !== '' && <p className="notes-lead">{block.lead}</p>}
      {paragraphs.map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </>
  );
}

function GearRow({ block }: { block: AboutGearBlock }) {
  return (
    <div className="gear-row">
      <span className="gear-label">{block.label}</span>
      <ul className="gear-list" aria-label="常用拍摄器材">
        {block.items.map((item, index) => (
          <li key={`${item}-${index}`}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function Principles({ block }: { block: AboutPrinciplesBlock }) {
  return (
    <div className="principles" aria-label="图鉴手记三则">
      {block.items.map((item, index) => {
        const Icon = PRINCIPLE_ICONS[item.icon] ?? Eye;
        return (
          <article className="principle" key={`${item.number}-${index}`}>
            <div className="principle-top">
              <span className="principle-num">{item.number}</span>
              <span className="principle-icon" aria-hidden="true">
                <Icon size={19} strokeWidth={1.7} />
              </span>
            </div>
            <div>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export default function FieldNotes({ config }: FieldNotesProps) {
  const enabledBlocks = config.blocks.filter((block) => block.enabled);

  // Quote blocks stand on their own; the remaining blocks flow through the
  // two-column notes grid (story + gear in the copy column, principles beside).
  const groups: NotesGroup[] = [];
  for (const block of enabledBlocks) {
    if (block.id === 'quote') {
      groups.push({ kind: 'quote', block });
      continue;
    }
    const previous = groups[groups.length - 1];
    if (previous && previous.kind === 'notes') previous.blocks.push(block);
    else groups.push({ kind: 'notes', blocks: [block] });
  }

  const hasStory = enabledBlocks.some((block) => block.id === 'story');

  return (
    <section
      className="section notes-section about-section"
      aria-labelledby={hasStory ? 'notes-title' : undefined}
      aria-label={hasStory ? undefined : '关于这本图鉴'}
    >
      <div className="notes-wash" aria-hidden="true" />
      <div className="container">
        {groups.map((group, groupIndex) => {
          if (group.kind === 'quote') {
            return (
              <div key={`quote-${groupIndex}`} className="notes-quote">
                <span className="notes-quote-mark" aria-hidden="true">
                  <Feather size={24} strokeWidth={1.6} />
                </span>
                <blockquote>{group.block.text}</blockquote>
                <cite>{group.block.cite}</cite>
              </div>
            );
          }

          const principles = group.blocks.find(
            (block): block is AboutPrinciplesBlock => block.id === 'principles',
          );
          const copyBlocks = group.blocks.filter(
            (block): block is AboutStoryBlock | AboutGearBlock =>
              block.id === 'story' || block.id === 'gear',
          );
          const firstCopyIndex = group.blocks.findIndex(
            (block) => block.id === 'story' || block.id === 'gear',
          );
          const principlesIndex = group.blocks.findIndex((block) => block.id === 'principles');
          const copyFirst = firstCopyIndex >= 0 && (principlesIndex < 0 || firstCopyIndex < principlesIndex);

          const copyColumn =
            copyBlocks.length > 0 ? (
              <div className="notes-copy">
                {copyBlocks.map((block) =>
                  block.id === 'story' ? (
                    <StoryCopy key="story" block={block} />
                  ) : (
                    <GearRow key="gear" block={block} />
                  ),
                )}
              </div>
            ) : null;
          const principlesColumn = principles ? (
            <Principles key="principles" block={principles} />
          ) : null;
          const singleColumn = !copyColumn || !principlesColumn;

          return (
            <div
              key={`notes-${groupIndex}`}
              className={cx('notes-grid', singleColumn && 'notes-grid--single')}
            >
              {copyFirst ? (
                <>
                  {copyColumn}
                  {principlesColumn}
                </>
              ) : (
                <>
                  {principlesColumn}
                  {copyColumn}
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
