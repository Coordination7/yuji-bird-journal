import { useState, type FormEvent } from 'react';
import { Check, Image as ImageIcon, LoaderCircle, RotateCcw, X } from 'lucide-react';
import type { BirdSpecies } from '../data/species';
import { cx, shortLocation } from '../lib/format';
import { getPhotoUrls, type HomeSettings, type SightingRecord } from '../lib/types';
import ModalShell from './ModalShell';

interface HeroSettingsModalProps {
  records: SightingRecord[];
  speciesById: Map<string, BirdSpecies>;
  settings: HomeSettings;
  initialHeroRecordId: string;
  onClose: () => void;
  onSave: (settings: HomeSettings) => Promise<void>;
}

const DEFAULT_TITLE = '循着羽迹，\n与飞鸟相遇。';
const DEFAULT_SUBTITLE = '把清晨、风和快门声，夹进这本观鸟图鉴。\n这里收藏我遇见的鸟、停驻的地方，以及每一张照片背后的参数。';

export default function HeroSettingsModal({
  records,
  speciesById,
  settings,
  initialHeroRecordId,
  onClose,
  onSave,
}: HeroSettingsModalProps) {
  const [heroRecordId, setHeroRecordId] = useState(settings.heroRecordId ?? initialHeroRecordId);
  const [title, setTitle] = useState(settings.title);
  const [subtitle, setSubtitle] = useState(settings.subtitle);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const selected = records.find((record) => record.id === heroRecordId) ?? records[0];
  const selectedSpecies = selected ? speciesById.get(selected.speciesId) : undefined;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !selected) return;
    setBusy(true);
    setError('');
    try {
      await onSave({ heroRecordId: selected.id, title, subtitle });
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败，请稍后再试');
      setBusy(false);
    }
  };

  const resetDefaults = () => {
    setTitle('');
    setSubtitle('');
  };

  return (
    <ModalShell onClose={onClose} labelledBy="hero-settings-title" className="hero-settings-modal">
      <header className="hero-settings-header">
        <div>
          <span className="record-header-kicker">Home hero · 首页展示</span>
          <h2 id="hero-settings-title">自定义首页展示大图</h2>
          <p>选择一张已收录的照片作为首页主视觉，也可以顺便改首页的标题与开场文字。</p>
        </div>
        <button type="button" className="record-close" onClick={onClose} aria-label="关闭首页展示设置" data-autofocus>
          <X size={20} />
        </button>
      </header>

      <form className="hero-settings-body" onSubmit={handleSubmit}>
        <section className="hero-settings-section">
          <div className="hero-settings-label">
            <span>
              <ImageIcon size={15} aria-hidden="true" />
              展示大图
            </span>
            <small>{selectedSpecies?.name ?? '照片'} · {selected ? shortLocation(selected.location.province, selected.location.city) : ''}</small>
          </div>
          <div className="hero-photo-picker" role="group" aria-label="选择首页展示照片">
            {records.map((record) => {
              const bird = speciesById.get(record.speciesId);
              const urls = getPhotoUrls(record);
              const active = record.id === selected?.id;
              return (
                <button
                  key={record.id}
                  type="button"
                  className={cx('hero-photo-option', active && 'is-active')}
                  aria-pressed={active}
                  aria-label={`选择 ${bird?.name ?? '鸟类'} · ${record.location.site}`}
                  onClick={() => setHeroRecordId(record.id)}
                >
                  <img
                    src={urls.thumb}
                    srcSet={urls.srcSet}
                    sizes="150px"
                    alt=""
                    style={{ objectPosition: record.cropPosition ?? '50% 50%' }}
                    loading="lazy"
                  />
                  <span className="hero-photo-option-name">{bird?.name ?? '未知鸟种'}</span>
                  {active && (
                    <span className="hero-photo-option-check" aria-hidden="true">
                      <Check size={14} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className="hero-settings-section hero-settings-text">
          <div className="hero-settings-label">
            <span>首页标题与开场文字</span>
            <button type="button" className="text-btn hero-settings-reset" onClick={resetDefaults}>
              <RotateCcw size={13} aria-hidden="true" />
              恢复默认文案
            </button>
          </div>
          <div className="form-field">
            <div className="form-label-row">
              <label htmlFor="hero-settings-title-input">主标题 <small>选填，最多两行</small></label>
              <span className="char-count">{title.length} / 60</span>
            </div>
            <textarea
              id="hero-settings-title-input"
              rows={2}
              value={title}
              maxLength={60}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={DEFAULT_TITLE}
            />
            <p className="form-hint">留空使用默认标题；按回车换行，建议不超过两行。</p>
          </div>
          <div className="form-field">
            <div className="form-label-row">
              <label htmlFor="hero-settings-subtitle-input">开场文字 <small>选填</small></label>
              <span className="char-count">{subtitle.length} / 140</span>
            </div>
            <textarea
              id="hero-settings-subtitle-input"
              rows={3}
              value={subtitle}
              maxLength={140}
              onChange={(event) => setSubtitle(event.target.value)}
              placeholder={DEFAULT_SUBTITLE}
            />
            <p className="form-hint">留空使用默认开场文字；第一行会显示在首页，最多支持三行。</p>
          </div>
        </section>

        {error && (
          <div className="record-save-error" role="alert">
            {error}
          </div>
        )}

        <div className="hero-settings-footer">
          <p>
            {selectedSpecies
              ? `当前选择：${selectedSpecies.name} · ${selected?.location.site ?? ''}`
              : '请选择一张照片'}
          </p>
          <div>
            <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>
              取消
            </button>
            <button type="submit" className="btn btn-dark" disabled={busy || !selected}>
              {busy ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
              {busy ? '正在保存…' : '保存首页设置'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
}
