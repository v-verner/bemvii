// Botões "Copiar mensagem" da página de convites (a CSP não deixa script dentro da página).
document.querySelectorAll('[data-copiar]').forEach(bt => bt.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(bt.dataset.copiar);
    bt.textContent = 'Copiado!';
  } catch {
    bt.textContent = 'Não deu: copie o link ao lado';
  }
  setTimeout(() => { bt.textContent = 'Copiar mensagem'; }, 2000);
}));
document.querySelectorAll('input.link').forEach(i => i.addEventListener('focus', () => i.select()));
