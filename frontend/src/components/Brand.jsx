export default function Brand({ compact = false, light = false }) {
  return (
    <span className={`brand ${compact ? "brand--compact" : ""} ${light ? "brand--light" : ""}`}>
      <svg className="brand__mark" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <path d="M8 31.5c5.3 0 5.3-4 10.7-4s5.3 4 10.6 4 5.4-4 10.7-4" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <path d="M8 38c5.3 0 5.3-4 10.7-4s5.3 4 10.6 4 5.4-4 10.7-4" stroke="currentColor" strokeWidth="3" strokeLinecap="round" opacity=".65" />
        <path d="M24 7 38 24H10L24 7Z" fill="currentColor" />
        <path d="M24 13v11h10" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity=".85" />
      </svg>
      <span className="brand__copy">
        <span className="brand__name">AQUA<span>CHILE</span></span>
        {!compact && <span className="brand__product">Gestión psicolaboral</span>}
      </span>
    </span>
  );
}
