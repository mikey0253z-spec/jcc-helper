export default function Loading() {
  return (
    <div className="page-skeleton" aria-busy="true" aria-label="正在加载页面">
      <div className="skeleton-line skeleton-title" />
      <div className="skeleton-line skeleton-sub" />
      <div className="skeleton-grid">
        <div className="skeleton-block skeleton-hero" />
        <div className="skeleton-block skeleton-side" />
      </div>
      <div className="skeleton-block skeleton-list" />
    </div>
  );
}
