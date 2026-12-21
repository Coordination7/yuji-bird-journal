import { Camera, Eye, Feather, ShieldCheck } from 'lucide-react';

const PRINCIPLES = [
  {
    number: '01',
    icon: Eye,
    title: '留一点距离',
    text: '用长焦代替靠近，用等待代替追逐。不为了画面惊飞一只正在休息的鸟。',
  },
  {
    number: '02',
    icon: ShieldCheck,
    title: '不公开敏感坐标',
    text: '对珍稀、营巢或越冬的鸟种，公开记录只保留到县域范围，给它们留一片安静。',
  },
  {
    number: '03',
    icon: Camera,
    title: '让参数说真话',
    text: '每张照片都保留真实的机身、镜头与曝光信息。EXIF 不会美化画面，它只负责如实作证。',
  },
];

export default function FieldNotes() {
  return (
    <section className="section notes-section about-section" aria-labelledby="notes-title">
      <div className="notes-wash" aria-hidden="true" />
      <div className="container">
        <div className="notes-grid">
          <div className="notes-copy">
            <span className="eyebrow">
              <i>03</i>
              About · 关于这本图鉴
            </span>
            <h1 id="notes-title" className="section-title notes-title">
              先看见，
              <br />
              再按下快门<span className="title-dot">.</span>
            </h1>
            <p className="notes-lead">“照片是相遇的凭证，不是占有的证明。”</p>
            <p>
              羽迹是一本持续更新的私人观鸟图鉴。从 2025 年春天开始，我把每一次与野鸟的相遇收进这里：
              一张照片、一个鸟种、一个地点，和相机替我留下的那一行参数。
            </p>
            <p>
              我喜欢在清晨出门，沿着水边或林缘慢慢走。大多数时候什么也遇不到，但偶尔，
              会有一只鸟愿意多停留几秒。那些几秒，就是这张图鉴被慢慢填满的原因。
            </p>

            <div className="gear-row">
              <span className="gear-label">随身器材</span>
              <ul className="gear-list" aria-label="常用拍摄器材">
                <li>Nikon Z8</li>
                <li>NIKKOR Z 600mm f/4 TC VR S</li>
                <li>NIKKOR Z 400mm f/4.5 VR S</li>
              </ul>
            </div>
          </div>

          <div className="principles" aria-label="图鉴手记三则">
            {PRINCIPLES.map((item) => {
              const Icon = item.icon;
              return (
                <article className="principle" key={item.number}>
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
        </div>

        <div className="notes-quote">
          <span className="notes-quote-mark" aria-hidden="true">
            <Feather size={24} strokeWidth={1.6} />
          </span>
          <blockquote>快门只负责留住光。等待、距离与克制，是镜头之外的事。</blockquote>
          <cite>— 羽迹 · 野外手记</cite>
        </div>
      </div>
    </section>
  );
}
