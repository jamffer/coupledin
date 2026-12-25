import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Monta o widget da Pluggy direto no <body>.
 *
 * O widget é um modal com `position: fixed` que deveria cobrir a tela inteira.
 * Dentro de um Card (que usa `backdrop-filter`, o efeito vidro) ou de um ancestral
 * com `transform`, o navegador passa a medir o `fixed` pelo card, e no celular a
 * janela ficava do tamanho do card. Os `z-index` do layout também a cobriam.
 */
export function PluggyPortal({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const el = document.createElement("div");
    el.setAttribute("data-pluggy-portal", "");
    document.body.appendChild(el);
    setHost(el);
    return () => {
      el.remove();
    };
  }, []);

  return host ? createPortal(children, host) : null;
}
