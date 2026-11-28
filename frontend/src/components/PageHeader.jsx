export default function PageHeader({ icon, eyebrow = "SGP Psicolaboral", title, description, actions }) {
  return (
    <header className="page-header">
      <div className="page-header__heading">
        <span className="page-header__icon" aria-hidden="true">
          <i className={`bi ${icon}`}></i>
        </span>
        <div>
          <span className="page-header__eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </header>
  );
}
