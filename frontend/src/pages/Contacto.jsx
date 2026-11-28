import { useState } from "react";
import { useToast } from "../context/ToastContext";
import { enviarMensajeContacto } from "../services/contacto";
import PageHeader from "../components/PageHeader";

function Contacto() {
  const { mostrarToast } = useToast();
  const [enviando, setEnviando] = useState(false);
  const [form, setForm] = useState({
    nombre: "",
    correo: "",
    institucion: "",
    asunto: "",
    mensaje: "",
  });

  const manejarCambio = (evento) => {
    setForm((actual) => ({ ...actual, [evento.target.name]: evento.target.value }));
  };

  const manejarEnvio = async (evento) => {
    evento.preventDefault();
    setEnviando(true);
    try {
      const resultado = await enviarMensajeContacto(form);
      const avisoEquipoEnviado = resultado.notificacionEquipo?.enviado;
      const confirmacionEnviada = resultado.confirmacionContacto?.enviado;

      if (avisoEquipoEnviado) {
        setForm({ nombre: "", correo: "", institucion: "", asunto: "", mensaje: "" });
      }

      if (avisoEquipoEnviado && confirmacionEnviada) {
        mostrarToast("Tu mensaje fue enviado al equipo y recibiste una confirmación por correo.", "success");
      } else if (avisoEquipoEnviado) {
        mostrarToast("Tu mensaje se envió correctamente al equipo. No se pudo enviar la confirmación a la dirección indicada.", "success");
      } else if (confirmacionEnviada) {
        mostrarToast("Recibiste la confirmación, pero el equipo no recibió tu mensaje. No lo reenvíes aún; contacta al administrador para revisar Resend.", "error");
      } else {
        throw new Error("No se pudo confirmar la entrega de los correos.");
      }
    } catch (error) {
      mostrarToast(error.message, "error");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="container mt-4 mb-5">
      <PageHeader
        icon="bi-question-circle-fill"
        eyebrow="Ayuda y soporte"
        title="Contacto"
        description="Resuelve tus dudas sobre el sistema con el equipo del proyecto."
      />

      <section className="bg-white rounded-4 shadow-sm p-3 p-md-4" aria-labelledby="titulo-formulario-contacto">
        <h3 id="titulo-formulario-contacto" className="h5 mb-3">Formulario de contacto</h3>
        <form onSubmit={manejarEnvio}>
          <div className="row g-3">
            <div className="col-md-6">
              <label className="form-label" htmlFor="contacto-nombre">Nombre</label>
              <input
                id="contacto-nombre"
                className="form-control"
                name="nombre"
                autoComplete="name"
                maxLength={150}
                value={form.nombre}
                onChange={manejarCambio}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="contacto-correo">Correo electrónico</label>
              <input
                id="contacto-correo"
                className="form-control"
                type="email"
                name="correo"
                autoComplete="email"
                maxLength={255}
                value={form.correo}
                onChange={manejarCambio}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="contacto-institucion">Institución / empresa (opcional)</label>
              <input
                id="contacto-institucion"
                className="form-control"
                name="institucion"
                maxLength={200}
                value={form.institucion}
                onChange={manejarCambio}
              />
            </div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="contacto-asunto">Asunto</label>
              <input
                id="contacto-asunto"
                className="form-control"
                name="asunto"
                maxLength={200}
                value={form.asunto}
                onChange={manejarCambio}
                required
              />
            </div>
            <div className="col-12">
              <label className="form-label" htmlFor="contacto-mensaje">Mensaje</label>
              <textarea
                id="contacto-mensaje"
                className="form-control"
                name="mensaje"
                rows={5}
                maxLength={10000}
                value={form.mensaje}
                onChange={manejarCambio}
                required
              />
            </div>
          </div>
          <div className="d-flex flex-wrap align-items-center gap-3 mt-4">
            <button type="submit" className="btn btn-success" disabled={enviando}>
              <i className={`bi ${enviando ? "bi-arrow-repeat" : "bi-send-fill"} me-2`}></i>
              {enviando ? "Enviando..." : "Enviar mensaje"}
            </button>
            <span className="small text-muted">El mensaje se enviará al equipo del proyecto.</span>
          </div>
        </form>
      </section>
    </div>
  );
}

export default Contacto;
