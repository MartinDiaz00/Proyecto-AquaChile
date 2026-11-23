import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import TextoSano from "./TextoSano";

describe("TextoSano", () => {
  afterEach(cleanup);

  it("muestra el texto cuando no contiene caracteres inválidos", () => {
    render(<TextoSano valor="Texto correcto" />);

    expect(screen.getByText("Texto correcto")).toBeTruthy();
    expect(screen.queryByTitle(/caracteres de codificación inválidos/)).toBeNull();
  });

  it("marca el texto cuando contiene caracteres de codificación inválidos", () => {
    render(<TextoSano valor={"Informaci\uFFFDn dañada"} />);

    const textoMarcado = screen.getByTitle(
      "El texto contiene caracteres de codificación inválidos",
    );
    expect(textoMarcado.textContent).toContain("Informaci\uFFFDn dañada");
    expect(textoMarcado.className).toContain("text-danger");
  });
});
