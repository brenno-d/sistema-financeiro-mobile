import AsyncStorage from '@react-native-async-storage/async-storage';

const chaveUsuarioAntigo = '@usuario_cadastrado';

export async function removerSenhaAntiga() {
  const json = await AsyncStorage.getItem(chaveUsuarioAntigo);
  if (!json) return;
  const perfil = JSON.parse(json);
  if (perfil && Object.hasOwn(perfil, 'senha')) {
    delete perfil.senha;
    await AsyncStorage.setItem(chaveUsuarioAntigo, JSON.stringify(perfil));
  }
}

export async function buscarLancamentosAntigos(email) {
  const chaves = { entrada: '@sistema_entradas', saida: '@sistema_saidas' };
  const dados = Object.fromEntries(await AsyncStorage.multiGet([chaveUsuarioAntigo, ...Object.values(chaves)]));
  const perfil = JSON.parse(dados[chaveUsuarioAntigo] ?? 'null');
  if (perfil?.email?.trim().toLowerCase() !== email?.toLowerCase()) return [];

  const lancamentosAntigos = [];
  for (const [acao, chave] of Object.entries(chaves)) {
    const lancamentos = JSON.parse(dados[chave] ?? '[]');
    if (!Array.isArray(lancamentos)) continue;
    lancamentos.forEach((lancamento, indice) => {
      const idAntigo = acao + ':' + (lancamento.id ?? '') + ':' + indice;
      lancamentosAntigos.push({ ...lancamento, acao, idAntigo });
    });
  }
  return lancamentosAntigos;
}
