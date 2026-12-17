export default function CodesLoading() {
  return (
    <div className="codes-page codes-redesign cc-loading" aria-busy="true" aria-label="正在加载热门阵容码">
      <div className="cc-skeleton-hero">
        <span className="cc-skel cc-sk-title" />
        <span className="cc-skel cc-sk-sub" />
      </div>
      <div className="cc-skeleton-toolbar">
        <span className="cc-skel cc-sk-search" />
        <span className="cc-skel cc-sk-seg" />
        <span className="cc-skel cc-sk-check" />
        <span className="cc-skel cc-sk-sort" />
      </div>
      <div className="cc-skeleton-list">
        {[0, 1, 2, 3].map((item) => (
          <div className="cc-skeleton-card" key={item}>
            <div className="cc-skeleton-top">
              <span className="cc-skel cc-sk-rank" />
              <span className="cc-skel cc-sk-avatar" />
              <span className="cc-skel cc-sk-info" />
              <span className="cc-skel cc-sk-heroes" />
              <span className="cc-skel cc-sk-copy" />
            </div>
            <div className="cc-skeleton-bottom">
              <span className="cc-skel cc-sk-label" />
              <span className="cc-skel cc-sk-pill" />
              <span className="cc-skel cc-sk-pill" />
              <span className="cc-skel cc-sk-pill" />
              <span className="cc-skel cc-sk-pill" />
              <span className="cc-skel cc-sk-pill" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
