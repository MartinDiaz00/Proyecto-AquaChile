import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./api";

function respuestaJson(datos, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    text: vi.fn().mockResolvedValue(typeof datos === "string" ? datos : JSON.stringify(datos)),
  };
}

describe("apiFetch", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("antepone la URL base, envía el token guardado y adjunta safeJson válido", async () => {
    localStorage.setItem("tokenSGP", "token-de-prueba");
    const fetchMock = vi.fn().mockResolvedValue(respuestaJson({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    const respuesta = await apiFetch("/candidatos", { method: "POST", body: JSON.stringify({ a: 1 }) });

    expect(fetchMock.mock.calls[0][0]).toContain("/candidatos");
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer token-de-prueba");
    expect(fetchMock.mock.calls[0][1].headers["Content-Type"]).toBe("application/json");
    await expect(respuesta.safeJson()).resolves.toEqual({ ok: true });
  });

  it("con FormData no fuerza Content-Type y respeta URLs absolutas", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuestaJson({}));
    vi.stubGlobal("fetch", fetchMock);
    const formulario = new FormData();
    formulario.append("archivo", new Blob(["x"]));

    await apiFetch("https://ejemplo.test/recurso", { method: "POST", body: formulario });

    expect(fetchMock.mock.calls[0][0]).toBe("https://ejemplo.test/recurso");
    expect(fetchMock.mock.calls[0][1].headers["Content-Type"]).toBeUndefined();
  });

  it("ante 401 limpia ambas sesiones y dispara el evento de expiración", async () => {
    localStorage.setItem("tokenSGP", "viejo");
    sessionStorage.setItem("tokenSGP", "viejo-2");
    const eventos = [];
    const escucha = (evento) => eventos.push(evento.type);
    window.addEventListener("sgp-session-expired", escucha);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaJson({ mensaje: "vencido" }, { ok: false, status: 401 })));

    await apiFetch("/auth/me");

    expect(localStorage.getItem("tokenSGP")).toBeNull();
    expect(sessionStorage.getItem("tokenSGP")).toBeNull();
    expect(eventos).toContain("sgp-session-expired");
    window.removeEventListener("sgp-session-expired", escucha);
  });

  it("si fetch falla, traduce el error a un mensaje comprensible", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    await expect(apiFetch("/candidatos")).rejects.toThrowError("No se pudo conectar con el servidor");
  });

  it("safeJson tolera respuestas vacías y no JSON", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 204, text: async () => "" })
      .mockResolvedValueOnce({ ok: true, status: 200, text: async () => "<html>error</html>" }));

    const vacia = await apiFetch("/uno");
    await expect(vacia.safeJson()).resolves.toEqual({});

    const html = await apiFetch("/dos");
    const datos = await html.safeJson();
    expect(datos._nonJson).toBe(true);
    expect(datos._raw).toContain("<html>");
  });
});
