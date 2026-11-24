import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { Button, Field } from '../../components/Controles';
import { SupabaseError } from '../../services/api/api';
import {
  atualizarSenha, encerrarRecuperacao, solicitarRedefinicao, verificarRecuperacao,
} from '../../services/api/autenticacao';
import { ui } from '../styles/estilos';

const rotulos = {
  solicitar: 'Enviar link',
  verificar: 'Confirmar recuperação',
  redefinir: 'Salvar nova senha',
};

function mensagemDeErro(erro, etapa) {
  if (!(erro instanceof SupabaseError)) return erro.message;
  if (erro.status === 0) return 'Verifique sua conexão e tente novamente.';
  if (erro.status === 429) return 'Aguarde um momento e tente novamente.';
  if (etapa === 'solicitar') return 'Não foi possível enviar o link agora. Tente novamente.';
  if (etapa === 'verificar') {
    return erro.status < 500
      ? 'O link ou código de recuperação é inválido ou expirou. Solicite um novo.'
      : 'Não foi possível confirmar a recuperação agora. Tente novamente.';
  }
  if (erro.code === 'same_password') return 'Escolha uma senha diferente da anterior.';
  if (erro.code === 'weak_password') return 'Escolha uma senha que atenda aos requisitos de segurança.';
  return 'Não foi possível salvar a senha agora. Tente novamente.';
}

export default function RecuperacaoSenha({ emailInicial, aoVoltar }) {
  const [etapa, setEtapa] = useState('solicitar');
  const [email, setEmail] = useState(emailInicial);
  const [prova, setProva] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const token = useRef(null);
  const enviando = useRef(false);

  async function enviar() {
    if (enviando.current) return;
    enviando.current = true;
    setOcupado(true);
    setErro('');

    try {
      if (etapa === 'solicitar') {
        const endereco = email.trim().toLowerCase();
        if (endereco.length > 180 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(endereco)) {
          throw new Error('Informe um e-mail válido.');
        }
        await solicitarRedefinicao(endereco);
        setEmail(endereco);
        setEtapa('verificar');
      } else if (etapa === 'verificar') {
        token.current = await verificarRecuperacao(email, prova);
        setProva('');
        setEtapa('redefinir');
      } else {
        const tamanhoEmBytes = encodeURIComponent(senha).replace(/%[0-9A-F]{2}/g, 'x').length;
        if ([...senha].length < 8 || tamanhoEmBytes > 72) {
          throw new Error('Informe uma senha com pelo menos 8 caracteres e até 72 bytes.');
        }
        if (senha !== confirmacao) throw new Error('As senhas não coincidem.');
        await atualizarSenha(token.current, senha);
        liberarToken();
        aoVoltar(email, 'Senha redefinida. Entre com sua nova senha.');
      }
    } catch (falha) {
      if (etapa === 'redefinir' && [401, 403].includes(falha.status)) {
        solicitarNovoLink();
        setErro('O acesso para redefinir a senha expirou. Solicite um novo link.');
      } else {
        setErro(mensagemDeErro(falha, etapa));
      }
    } finally {
      enviando.current = false;
      setOcupado(false);
    }
  }

  function liberarToken() {
    encerrarRecuperacao(token.current);
    token.current = null;
  }

  function solicitarNovoLink() {
    liberarToken();
    setProva('');
    setSenha('');
    setConfirmacao('');
    setErro('');
    setEtapa('solicitar');
  }

  return (
    <KeyboardAvoidingView style={ui.pagina} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[
        ui.content,
        { flexGrow: 1, justifyContent: 'center' },
      ]}>
        <View style={ui.card}>
          <Text accessibilityRole="header" style={ui.subtitle}>
            {etapa === 'solicitar' ? 'Esqueci minha senha' : 'Redefinir senha'}
          </Text>
          {etapa === 'solicitar' && (
            <>
              <Text style={ui.muted}>Informe o e-mail da sua conta para receber um link de recuperação.</Text>
              <Field label="E-mail" value={email} onChangeText={setEmail} autoComplete="email"
                autoCapitalize="none" keyboardType="email-address" maxLength={180} editable={!ocupado} />
            </>
          )}
          {etapa === 'verificar' && (
            <>
              <Text style={ui.muted}>
                Se houver uma conta com esse e-mail, você receberá as instruções de recuperação.
                Copie o link do e-mail e cole abaixo, ou digite o código, se tiver recebido um.
              </Text>
              <Field label="Link ou código de recuperação" value={prova} onChangeText={setProva}
                autoCapitalize="none" autoCorrect={false} maxLength={4096} editable={!ocupado} />
            </>
          )}
          {etapa === 'redefinir' && (
            <>
              <Field label="Nova senha" value={senha} onChangeText={setSenha}
                autoComplete="new-password" secureTextEntry editable={!ocupado} />
              <Text style={ui.muted}>Use pelo menos 8 caracteres.</Text>
              <Field label="Confirmar nova senha" value={confirmacao} onChangeText={setConfirmacao}
                autoComplete="new-password" secureTextEntry editable={!ocupado} />
            </>
          )}
          {!!erro && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={ui.erro}>{erro}</Text>}
          <Button label={rotulos[etapa]} onPress={enviar} busy={ocupado} />
          {etapa === 'verificar' && (
            <Button label="Solicitar novo link" onPress={solicitarNovoLink} secondary disabled={ocupado} />
          )}
          <Button label="Voltar ao login" onPress={() => {
            liberarToken();
            aoVoltar(email);
          }} secondary disabled={ocupado} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
