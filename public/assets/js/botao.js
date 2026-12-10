// Botão ocupado: troca o texto pelo que está acontecendo ("Verificando…", "Gerando Pix…"), trava contra toque duplo
// e mostra um giro pequeno. Devolve uma função que solta o botão (com o texto antigo ou um novo).
export function ocupar(bt, texto) {
  if (!bt) return () => {};
  const antes = bt.textContent;
  bt.disabled = true;
  bt.classList.add('ocupado');
  bt.setAttribute('aria-busy', 'true');
  bt.textContent = texto;
  return novo => {
    bt.disabled = false;
    bt.classList.remove('ocupado');
    bt.removeAttribute('aria-busy');
    bt.textContent = novo ?? antes;
  };
}

/** Muda o texto de um botão que já está ocupado (próxima etapa da mesma espera). */
export function etapa(bt, texto) { if (bt?.classList.contains('ocupado')) bt.textContent = texto; }
