import { Text, View } from 'react-native';
import { nomeDaConta, nomeDoCartao } from '../src/financeiro/extrato';
import { formatarData, emReais } from '../src/financeiro/formatar';
import { Badge, IconButton } from './Controles';
import { AvisoPendente } from './Pagina';
import { ui } from '../src/styles/estilos';

const iconePagamento = 'check-circle-outline';

export default function CardLancamento({ lancamento, dadosDoMes, confirmarLancamento, abrirFormulario }) {
  const destino = lancamento.destino ? ' → ' + nomeDaConta(dadosDoMes, lancamento.destino) : '';
  const cartao = lancamento.cartao && dadosDoMes.cartoes.find(cartaoDaConta => cartaoDaConta.cd_cartao === lancamento.cartao);
  const receita = lancamento.tipo === 'entrada';
  const despesa = lancamento.tipo === 'saida';
  return <View style={ui.card}>
    <View style={ui.between}>
      <View style={ui.grow}><Text style={ui.label}>{lancamento.descricao}</Text>
        <Text style={ui.muted}>{lancamento.categoria} · {formatarData(lancamento.data)}</Text>
        <Text style={ui.muted}>{nomeDaConta(dadosDoMes, lancamento.conta)}{destino}</Text>
        {(lancamento.metodo || cartao || lancamento.parcela) ? <Text style={ui.muted}>
          {[lancamento.metodo, cartao && nomeDoCartao(cartao), lancamento.parcela && 'Parcela ' + lancamento.parcela].filter(Boolean).join(' · ')}
        </Text> : null}
      </View>
      <Text style={[ui.label, receita && ui.entrada, despesa && ui.saida]}>
        {receita ? '+ ' : despesa ? '− ' : ''}{emReais(lancamento.valor)}
      </Text>
    </View>
    <View style={ui.between}>
      <View style={[ui.wrap, ui.grow]}>
        <Badge tone={lancamento.status === 'efetivado' ? 'green' : 'amber'}>{lancamento.status === 'efetivado' ? 'Efetivado' : 'Pendente'}</Badge>
        <AvisoPendente pending={lancamento.localPending} />
      </View>
      <View style={ui.cartaoDaConta}>
        {lancamento.edit && <IconButton name="pencil-outline" label={'Editar ' + lancamento.descricao} onPress={() => abrirFormulario(lancamento.edit)} />}
        {lancamento.action && (lancamento.action.acao !== 'pagar_fixa' || dadosDoMes.extensao_disponivel) &&
          <IconButton name={iconePagamento} label={(despesa ? 'Marcar como paga: ' : 'Confirmar recebimento: ') + lancamento.descricao}
            onPress={() => confirmarLancamento(lancamento.action, lancamento.descricao)} />}
      </View>
    </View>
  </View>;
}
