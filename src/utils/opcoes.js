export function opcoes(pares) {
  return pares.map(([valor, rotulo]) => ({ value: valor, label: rotulo }));
}

export function opcoesDeRegistros(registros, campoId, rotulo) {
  return registros.map(registro => ({
    value: registro[campoId],
    label: typeof rotulo === 'function' ? rotulo(registro) : registro[rotulo],
  }));
}
