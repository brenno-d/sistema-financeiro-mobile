import { useContext } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { FinanceiroContext } from '../financeiro/contexto';
import { formatarData } from '../financeiro/formatar';
import { idsRelacionados } from '../financeiro/lancamentos';
import { estadoDaSincronizacao } from '../../components/header';
import { Badge, Button, IconButton, Section } from '../../components/Controles';
import Pagina from '../../components/Pagina';
import { nomesFormularios } from '../formularios/campos';
import { ui } from '../styles/estilos';

const nomesAcoes = {
  ...nomesFormularios, pagar: 'Pagamento', pagar_fixa: 'Pagamento recorrente', receber_entrada_fixa: 'Recebimento recorrente',
};

function rotuloDaOperacao(erroDePermissao, erroDoLancamento, aguardaOutroRegistro) {
  if (erroDePermissao) return 'Permissão negada';
  if (erroDoLancamento) return 'Revisar';
  if (aguardaOutroRegistro) return 'Aguardando outro registro';
  return 'Aguardando envio';
}

export default function Sincronizacao({ navigation }) {
  const { financeiro, sairDaConta } = useContext(FinanceiroContext);
  const { operacoesPendentes, erroSincronizacao, lancamentosAntigos } = financeiro;
  const idsNaFila = new Set(operacoesPendentes.map(operacao => operacao.cd_operacao));
  const erroGeral = erroSincronizacao && !erroSincronizacao.operacaoId ? erroSincronizacao.mensagem : null;

  function abrirFormulario(configuracao) {
    navigation.navigate('Formulario', { configuracao });
  }

  function confirmarRemocao(operacao) {
    Alert.alert('Remover da fila?', 'A alteração local será desfeita.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: () => {
        financeiro.removerDaFila(operacao).catch(erro => Alert.alert('Fila de sincronização', erro.message));
      } },
    ]);
  }

  return <Pagina financeiro={financeiro}>
    <View style={ui.between}><Text style={[ui.title, ui.grow]}>Sincronização</Text>
      <IconButton name="close" label="Fechar sincronização" onPress={navigation.goBack} /></View>
    <View style={ui.card}>
      <Text style={ui.text}>{estadoDaSincronizacao(financeiro).texto}</Text>
      <Text style={ui.muted}>Quando você está offline, as mudanças ficam armazenadas no aparelho. Elas são sincronizadas quando você volta a ficar online.</Text>
      {erroGeral && <Text selectable style={ui.erro}>{erroGeral}</Text>}
      {erroSincronizacao?.status === 401 ? <Button label="Entrar novamente" onPress={sairDaConta} /> :
        <Button label="Sincronizar agora" disabled={financeiro.online === false} busy={financeiro.sincronizando} onPress={financeiro.sincronizar} />}
    </View>
    <Section title={'Pendências (' + operacoesPendentes.length + ')'}>
      {!operacoesPendentes.length && <Text style={ui.muted}>Nenhuma alteração aguardando envio.</Text>}
      {operacoesPendentes.map(operacao => {
        const dados = operacao.ds_dados_operacao;
        const aguardaOutroRegistro = idsRelacionados(dados).some(id => idsNaFila.has(id));
        const erroDePermissao = erroSincronizacao?.operacaoId === operacao.cd_operacao ? erroSincronizacao.mensagem : null;
        const descricao = dados.descricao || dados.nome || dados.mes || '';
        const editando = dados.id && ['entrada', 'saida'].includes(dados.acao);
        const nomeDaAcao = nomesAcoes[dados.acao];
        const titulo = editando ? 'Edição de ' + nomeDaAcao.toLowerCase() : nomeDaAcao;

        return <View key={operacao.cd_operacao} style={styles.operacao}>
          <View style={ui.divisor} />
          <Text style={ui.label}>{titulo}{descricao ? ' · ' + descricao : ''}</Text>
          <Text style={ui.muted}>{formatarData(dados.ocorrido_em)}</Text>
          <Badge tone={operacao.ds_erro || erroDePermissao ? 'red' : 'amber'}>
            {rotuloDaOperacao(erroDePermissao, operacao.ds_erro, aguardaOutroRegistro)}
          </Badge>
          {erroDePermissao && <Text selectable style={ui.erro}>{erroDePermissao}</Text>}
          {operacao.ds_erro && <Text style={ui.erro}>{operacao.ds_erro}</Text>}
          <View style={ui.wrap}>
            {operacao.ds_erro && nomesFormularios[dados.acao] && <Button label="Corrigir" secondary
              onPress={() => abrirFormulario({ acao: dados.acao, operacao })} />}
            {(!operacao.ds_requisicao || operacao.ds_erro) && <Button label="Remover" danger onPress={() => confirmarRemocao(operacao)} />}
          </View>
        </View>;
      })}
    </Section>
    {lancamentosAntigos.length > 0 && <Section title="Lançamentos da versão anterior">
      <Text style={ui.muted}>Confira cada lançamento e selecione a conta e a categoria correspondentes antes de enviar.</Text>
      {lancamentosAntigos.map(lancamento => {
        const temDescricao = lancamento.descricao && lancamento.descricao !== 'Nenhuma descrição';
        const titulo = temDescricao ? lancamento.descricao : lancamento.fornecedor ?? lancamento.destinatario;
        return <View key={lancamento.idAntigo} style={ui.between}>
          <View style={ui.grow}>
            <Text style={ui.label}>{titulo || nomesFormularios[lancamento.acao]}</Text>
            <Text style={ui.muted}>{lancamento.data} · R$ {lancamento.valor} · {lancamento.categoria}</Text>
            {lancamento.conta && <Text style={ui.muted}>Conta anterior · {lancamento.conta}</Text>}
          </View>
          <Button label="Revisar" secondary disabled={!financeiro.temDadosDeReferencia} onPress={() => abrirFormulario({
            acao: lancamento.acao,
            idAntigo: lancamento.idAntigo,
            dadosIniciais: { descricao: titulo, valor: lancamento.valor, data: lancamento.data, vencimento: lancamento.data },
          })} />
        </View>;
      })}
    </Section>}
  </Pagina>;
}

const styles = StyleSheet.create({
  operacao: { gap: 7 },
});
