const ESTILOS = {
  Pendiente: { clase: "badge-estado--pendiente", icono: "bi-hourglass-split" },
  "En proceso": { clase: "badge-estado--proceso", icono: "bi-arrow-repeat" },
  Finalizada: { clase: "badge-estado--finalizada", icono: "bi-check-circle-fill" },
};

export default function StatusBadge({ estado }) {
  const estilo = ESTILOS[estado] || { clase: "badge-estado--otro", icono: "bi-circle" };
  return (
    <span className={`badge badge-estado ${estilo.clase}`}>
      <i className={`bi ${estilo.icono} me-1`} aria-hidden="true"></i>
      {estado}
    </span>
  );
}
