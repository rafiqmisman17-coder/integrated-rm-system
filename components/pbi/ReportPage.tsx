/** Power BI–style report page: large light title, subtitle, actions on the right, grey canvas. */
export default function ReportPage({
  title,
  subtitle,
  actions,
  children,
  narrow,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  narrow?: boolean;
}) {
  return (
    <div className="pbi pbi-page">
      <div className="pbi-titlebar" style={{ paddingTop: 18 }}>
        <div style={{ minWidth: 0 }}>
          <h1 className="pbi-title">{title}</h1>
          {subtitle && <p className="pbi-subtitle">{subtitle}</p>}
        </div>
        {actions && <div className="row" style={{ gap: 8 }}>{actions}</div>}
      </div>
      <div className="pbi-page-body" style={narrow ? { maxWidth: 1000 } : undefined}>{children}</div>
    </div>
  );
}
