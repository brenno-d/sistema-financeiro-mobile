import React, { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import {
  mensagemDeAutenticacao,
  entrar,
  cadastrar,
  reenviarConfirmacao,
} from '../../services/api/autenticacao';
import { configurado } from '../../services/api/api';
import { Button, Field } from '../../components/Controles';
import { ui } from '../styles/estilos';
import RecuperacaoSenha from './RecuperacaoSenha';

export default function Autenticacao({ aoEntrar, aviso }) {
  const [modo, setModo] = useState('login');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [mensagem, setMensagem] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const bloqueado = useRef(false);
  const criandoConta = modo === 'signup';

  function recuperarSenha() {
    setSenha('');
    setConfirmacao('');
    setMensagem(null);
    setModo('recuperar');
  }

  async function enviarFormulario(reenviarEmail = false) {
    if (bloqueado.current) return;
    const emailNormalizado = email.trim().toLowerCase();
    bloqueado.current = true;
    setOcupado(true);
    setMensagem(null);
    try {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalizado))
        throw new Error('Informe um e-mail válido.');
      if (reenviarEmail) {
        await reenviarConfirmacao(emailNormalizado);
        setMensagem({
          texto: 'Se o cadastro estiver pendente, o link de confirmação será enviado ao e-mail.',
        });
      } else if (criandoConta) {
        if (!nome.trim()) throw new Error('Informe seu nome.');
        if (senha.length < 8)
          throw new Error('A senha precisa ter pelo menos 8 caracteres.');
        if (senha !== confirmacao)
          throw new Error('As senhas precisam ser iguais.');
        setMensagem({ texto: await cadastrar(nome.trim(), emailNormalizado, senha) });
        setModo('login');
        setSenha('');
        setConfirmacao('');
      } else {
        if (!senha) throw new Error('Informe sua senha.');
        aoEntrar(await entrar(emailNormalizado, senha));
      }
    } catch (erro) {
      setMensagem({ texto: mensagemDeAutenticacao(erro), error: true });
    } finally {
      bloqueado.current = false;
      setOcupado(false);
    }
  }

  if (modo === 'recuperar') {
    return (
      <RecuperacaoSenha
        emailInicial={email}
        aoVoltar={(emailRecuperacao, mensagemRecuperacao) => {
          setEmail(emailRecuperacao);
          setMensagem(mensagemRecuperacao ? { texto: mensagemRecuperacao } : null);
          setModo('login');
        }}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={ui.pagina}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          ui.content,
          { flexGrow: 1, justifyContent: 'center' },
        ]}>
        <Text style={[ui.title, { fontSize: 32, textAlign: 'center' }]}>myFin</Text>
        <View style={ui.card}>
          <Text accessibilityRole="header" style={ui.subtitle}>
            {criandoConta ? 'Criar conta' : 'Entrar'}
          </Text>
          {criandoConta && (
            <Field
              label="Nome"
              value={nome}
              onChangeText={setNome}
              autoComplete="name"
              maxLength={70}
            />
          )}
          <Field
            label="E-mail"
            value={email}
            onChangeText={setEmail}
            autoComplete="email"
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <Field
            label="Senha"
            value={senha}
            onChangeText={setSenha}
            autoComplete={criandoConta ? 'new-password' : 'current-password'}
            secureTextEntry
          />
          {criandoConta && (
            <Field
              label="Confirmar senha"
              value={confirmacao}
              onChangeText={setConfirmacao}
              secureTextEntry
            />
          )}
          <Text
            accessibilityLiveRegion="polite"
            style={mensagem?.error || !configurado ? ui.erro : ui.muted}>
            {mensagem?.texto ??
              (!configurado
                ? 'Configure a conexão do MyFin no arquivo .env.'
                : aviso ||
                  'Entre com sua conta. O primeiro acesso precisa de internet.')}
          </Text>
          <Button
            label={criandoConta ? 'Criar conta' : 'Entrar'}
            busy={ocupado}
            disabled={!configurado}
            onPress={() => enviarFormulario()}
          />
          {!criandoConta && (
            <Button label="Esqueci minha senha" secondary disabled={ocupado || !configurado} onPress={recuperarSenha} />
          )}
          <Button
            label={criandoConta ? 'Já tenho conta' : 'Criar conta'}
            secondary
            disabled={ocupado}
            onPress={() => {
              setModo(criandoConta ? 'login' : 'signup');
              setMensagem(null);
            }}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
