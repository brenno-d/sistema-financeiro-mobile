import { openDatabaseAsync } from 'expo-sqlite';

let bancoEmAbertura;

async function iniciarBanco() {
  const banco = await openDatabaseAsync('financas.db');
  await banco.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS tb_paineis_mensais (
      id_usuario_local TEXT NOT NULL,
      dt_mes_referencia TEXT NOT NULL,
      nr_revisao INTEGER NOT NULL,
      ds_dados_painel TEXT NOT NULL,
      PRIMARY KEY (id_usuario_local, dt_mes_referencia)
    );
    CREATE TABLE IF NOT EXISTS tb_fila_sincronizacao (
      nr_posicao INTEGER PRIMARY KEY AUTOINCREMENT,
      id_usuario_local TEXT NOT NULL,
      cd_operacao TEXT NOT NULL,
      id_requisicao TEXT NOT NULL,
      ds_dados_operacao TEXT NOT NULL,
      ds_requisicao TEXT,
      ds_confirmacao TEXT,
      nr_revisao INTEGER,
      ds_erro TEXT,
      id_lancamento_antigo TEXT,
      UNIQUE (id_usuario_local, cd_operacao),
      UNIQUE (id_usuario_local, id_lancamento_antigo)
    );
    CREATE INDEX IF NOT EXISTS ix_fila_sincronizacao_usuario
      ON tb_fila_sincronizacao (id_usuario_local, nr_posicao);
  `);
  return banco;
}

function abrirBanco() {
  if (!bancoEmAbertura) {
    bancoEmAbertura = iniciarBanco().catch(erro => {
      bancoEmAbertura = undefined;
      throw erro;
    });
  }
  return bancoEmAbertura;
}

function lerMesSalvo(linha) {
  return linha && {
    ...linha,
    ds_dados_painel: JSON.parse(linha.ds_dados_painel),
  };
}

export async function buscarDadosDoMes(usuario, mes) {
  const banco = await abrirBanco();
  const mesSalvo = await banco.getFirstAsync(
    'SELECT * FROM tb_paineis_mensais WHERE id_usuario_local = ? AND dt_mes_referencia = ?', usuario, mes,
  );
  const ultimoMesSalvo = mesSalvo ? null : await banco.getFirstAsync(
    `SELECT * FROM tb_paineis_mensais WHERE id_usuario_local = ?
      ORDER BY nr_revisao DESC, dt_mes_referencia DESC LIMIT 1`, usuario,
  );
  return { mesSalvo: lerMesSalvo(mesSalvo), ultimoMesSalvo: lerMesSalvo(ultimoMesSalvo) };
}

export async function salvarDadosDoMes(usuario, mes, revisao, dados) {
  const banco = await abrirBanco();
  await banco.runAsync(
    `INSERT OR REPLACE INTO tb_paineis_mensais (id_usuario_local, dt_mes_referencia, nr_revisao, ds_dados_painel)
      VALUES (?, ?, ?, ?)`,
    usuario, mes, revisao, JSON.stringify(dados),
  );
}

export async function buscarFila(usuario) {
  const banco = await abrirBanco();
  const linhas = await banco.getAllAsync(
    'SELECT * FROM tb_fila_sincronizacao WHERE id_usuario_local = ? ORDER BY nr_posicao', usuario,
  );
  return linhas.map(linha => ({
    ...linha,
    ds_dados_operacao: JSON.parse(linha.ds_dados_operacao),
    ds_requisicao: linha.ds_requisicao && JSON.parse(linha.ds_requisicao),
    ds_confirmacao: linha.ds_confirmacao && JSON.parse(linha.ds_confirmacao),
  }));
}

export async function buscarUltimaRevisao(usuario) {
  const banco = await abrirBanco();
  const { revisao } = await banco.getFirstAsync(
    'SELECT COALESCE(MAX(nr_revisao), 0) AS revisao FROM tb_fila_sincronizacao WHERE id_usuario_local = ?', usuario,
  );
  return revisao;
}

export async function adicionarNaFila(usuario, id, dadosDaOperacao, idAntigo = null) {
  const banco = await abrirBanco();
  await banco.runAsync(
    `INSERT INTO tb_fila_sincronizacao (id_usuario_local, cd_operacao, id_requisicao, ds_dados_operacao, id_lancamento_antigo)
      VALUES (?, ?, ?, ?, ?)`,
    usuario, id, id, JSON.stringify(dadosDaOperacao), idAntigo,
  );
}

export async function prepararEnvio(usuario, id, envioPreparado) {
  const banco = await abrirBanco();
  const resultado = await banco.runAsync(
    `UPDATE tb_fila_sincronizacao SET ds_requisicao = ?
      WHERE id_usuario_local = ? AND cd_operacao = ?
        AND ds_requisicao IS NULL AND ds_confirmacao IS NULL AND ds_erro IS NULL`,
    JSON.stringify(envioPreparado), usuario, id,
  );
  return resultado.changes > 0;
}

export async function confirmarEnvio(usuario, id, confirmacao) {
  const banco = await abrirBanco();
  await banco.runAsync(
    `UPDATE tb_fila_sincronizacao SET ds_confirmacao = ?, ds_erro = NULL, nr_revisao =
      (SELECT COALESCE(MAX(nr_revisao), 0) + 1 FROM tb_fila_sincronizacao WHERE id_usuario_local = ?)
      WHERE id_usuario_local = ? AND cd_operacao = ? AND ds_confirmacao IS NULL`,
    JSON.stringify(confirmacao), usuario, usuario, id,
  );
}

export async function registrarFalhaNaFila(usuario, id, mensagem) {
  const banco = await abrirBanco();
  await banco.runAsync(
    `UPDATE tb_fila_sincronizacao SET ds_erro = ?
      WHERE id_usuario_local = ? AND cd_operacao = ? AND ds_confirmacao IS NULL`,
    mensagem, usuario, id,
  );
}

export async function corrigirOperacao(usuario, id, idDoEnvio, dadosDaOperacao) {
  const banco = await abrirBanco();
  const resultado = await banco.runAsync(
    `UPDATE tb_fila_sincronizacao SET id_requisicao = ?, ds_dados_operacao = ?, ds_requisicao = NULL, ds_erro = NULL
      WHERE id_usuario_local = ? AND cd_operacao = ? AND ds_confirmacao IS NULL AND ds_erro IS NOT NULL`,
    idDoEnvio, JSON.stringify(dadosDaOperacao), usuario, id,
  );
  if (!resultado.changes) throw new Error('Esta operação já está em processamento. Atualize a fila.');
}

export async function descartarOperacao(usuario, id) {
  const banco = await abrirBanco();
  const resultado = await banco.runAsync(
    `DELETE FROM tb_fila_sincronizacao WHERE id_usuario_local = ? AND cd_operacao = ?
      AND ds_confirmacao IS NULL AND (ds_requisicao IS NULL OR ds_erro IS NOT NULL)`,
    usuario, id,
  );
  if (!resultado.changes) throw new Error('Aguarde a confirmação da sincronização desta operação.');
}
