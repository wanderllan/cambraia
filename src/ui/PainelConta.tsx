// src/ui/PainelConta.tsx
"use client";

import { useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import type { User } from "firebase/auth";
import { auth, nuvemConfigurada } from "@/cloud/firebase";
import {
  abrirProjeto,
  apagarProjeto,
  listarProjetos,
  salvarProjeto,
} from "@/cloud/projetos";
import type { ProjetoResumo } from "@/cloud/projetos";
import ZonaPerigo from "@/ui/ZonaPerigo";
import AvisoLegal from "@/ui/AvisoLegal";
import type { Prancha } from "@/core/prancha";
import type { Receita } from "@/core/receita";

type Props = {
  usuario: User | null;
  carregando: boolean;
  prancha: Prancha | null;
  receita: Receita;
  onAbrirProjeto: (receita: Receita, nome: string) => void;
  onContaExcluida: () => void;
};

// Traduz os códigos de erro do Firebase. Sem isso o usuário recebe
// "auth/invalid-credential" e não tem ideia do que corrigir.
function traduzir(codigo: string): string {
  const mapa: Record<string, string> = {
    "auth/invalid-credential": "E-mail ou senha incorretos.",
    "auth/wrong-password": "E-mail ou senha incorretos.",
    "auth/user-not-found": "E-mail ou senha incorretos.",
    "auth/email-already-in-use": "Este e-mail já tem conta. Use Entrar.",
    "auth/weak-password": "A senha precisa de pelo menos 6 caracteres.",
    "auth/invalid-email": "O e-mail digitado não parece válido.",
    "auth/too-many-requests": "Muitas tentativas seguidas. Aguarde alguns minutos.",
    "auth/network-request-failed": "Sem conexão com a nuvem. Verifique sua internet.",
    "auth/operation-not-allowed":
      "O login por e-mail e senha não está ativado no console do Firebase.",
  };
  return mapa[codigo] ?? `Falha na autenticação (${codigo}).`;
}

export default function PainelConta({
  usuario,
  carregando,
  prancha,
  receita,
  onAbrirProjeto,
  onContaExcluida,
}: Props) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
    const [modo, setModo] = useState<"entrar" | "criar" | "recuperar">("entrar");
  const [ocupado, setOcupado] = useState(false);
  const [msgErro, setMsgErro] = useState<string | null>(null);
  const [msgOk, setMsgOk] = useState<string | null>(null);

  const [projetos, setProjetos] = useState<ProjetoResumo[]>([]);
  const [carregandoLista, setCarregandoLista] = useState(false);
  const [projetoAtualId, setProjetoAtualId] = useState<string | null>(null);

  async function recarregarLista() {
    setCarregandoLista(true);
    const resultado = await listarProjetos();
    setCarregandoLista(false);

    if (!resultado.ok) {
      setMsgErro(resultado.motivo);
      return;
    }
    setProjetos(resultado.projetos);
  }

  useEffect(() => {
    if (!usuario) return;

    const timeoutId = window.setTimeout(() => {
      void recarregarLista();
    }, 0);

    return () => window.clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario?.uid]);

  async function entrarOuCriar() {
    if (!auth) return;

    setMsgErro(null);
    setMsgOk(null);

    if (!email.includes("@")) {
      setMsgErro("Digite um e-mail válido.");
      return;
    }
    if (senha.length < 6) {
      setMsgErro("A senha precisa de pelo menos 6 caracteres.");
      return;
    }

    setOcupado(true);
    try {
      if (modo === "criar") {
        await createUserWithEmailAndPassword(auth, email.trim(), senha);
        setMsgOk("Conta criada e conectada.");
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), senha);
        setMsgOk("Conectado.");
      }
      setSenha("");
    } catch (erro) {
      const codigo = (erro as { code?: string }).code ?? "";
      setMsgErro(traduzir(codigo));
    } finally {
      setOcupado(false);
    }
  }

    async function enviarRecuperacao() {
    if (!auth) return;

    setMsgErro(null);
    setMsgOk(null);

    const alvo = email.trim();

    if (!alvo.includes("@")) {
      setMsgErro("Digite o e-mail da conta para receber o link.");
      return;
    }

    setOcupado(true);
    try {
      await sendPasswordResetEmail(auth, alvo);
      // A mensagem NÃO confirma que o e-mail existe. Se confirmasse, qualquer
      // pessoa poderia digitar e-mails e descobrir quem tem conta aqui.
      setMsgOk(
        "Se este e-mail tiver conta, o link de redefinição chega em alguns minutos. Confira também a pasta de spam."
      );
      setSenha("");
    } catch (erro) {
      const codigo = (erro as { code?: string }).code ?? "";
      // Os casos abaixo vazam informação de propósito, porque impedem o
      // usuário de resolver sozinho: sem isso ele fica tentando e não entende.
      if (codigo === "auth/invalid-email") {
        setMsgErro("O e-mail digitado não parece válido.");
      } else if (codigo === "auth/too-many-requests") {
        setMsgErro(
          "Muitos pedidos de redefinição em pouco tempo. Aguarde alguns minutos e tente de novo."
        );
      } else if (codigo === "auth/network-request-failed") {
        setMsgErro("Sem conexão com a nuvem. Verifique sua internet.");
      } else if (codigo === "auth/operation-not-allowed") {
        setMsgErro(
          "O login por e-mail e senha não está ativado no console do Firebase."
        );
      } else {
        setMsgErro(traduzir(codigo));
      }
    } finally {
      setOcupado(false);
    }
  }

  async function sair() {
    if (!auth) return;
    await signOut(auth);
    setMsgOk("Sessão encerrada.");
  }

  async function salvar() {
    if (!prancha) {
      setMsgErro("Abra uma imagem antes de salvar um projeto.");
      return;
    }

    setMsgErro(null);
    setMsgOk(null);
    setOcupado(true);

    const resultado = await salvarProjeto({
      id: projetoAtualId ?? undefined,
      nome: prancha.nome,
      largura: prancha.largura,
      altura: prancha.altura,
      receita,
    });

    setOcupado(false);

    if (!resultado.ok) {
      setMsgErro(resultado.motivo);
      return;
    }

    setProjetoAtualId(resultado.id);
    setMsgOk("Projeto salvo na nuvem.");
    recarregarLista();
  }

  async function abrir(id: string) {
    setMsgErro(null);
    setMsgOk(null);
    setOcupado(true);
    const resultado = await abrirProjeto(id);
    setOcupado(false);

    if (!resultado.ok) {
      setMsgErro(resultado.motivo);
      return;
    }

    setProjetoAtualId(id);
    onAbrirProjeto(resultado.receita, resultado.nome);
  }

  async function apagar(id: string) {
    // Confirmação explícita: apagar não tem desfazer.
    const confirmado = window.confirm(
      "Apagar este projeto da nuvem? A ação não pode ser desfeita."
    );
    if (!confirmado) return;

    setOcupado(true);
    const resultado = await apagarProjeto(id);
    setOcupado(false);

    if (!resultado.ok) {
      setMsgErro(resultado.motivo ?? "Falha ao apagar.");
      return;
    }

    if (projetoAtualId === id) setProjetoAtualId(null);
    setMsgOk("Projeto apagado.");
    recarregarLista();
  }

  if (!nuvemConfigurada) {
    return (
      <section className="p-3">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">
          Conta
        </h2>
        <p className="text-[11px] leading-relaxed text-neutral-400">
          A nuvem não está configurada neste ambiente. Crie o arquivo{" "}
          <code className="text-[#e0a377]">.env.local</code> na raiz do projeto
          com as quatro variáveis do Firebase e reinicie o servidor.
        </p>
      </section>
    );
  }

  if (carregando) {
    return (
      <section className="p-3">
        <p className="text-[11px] text-neutral-500">Verificando sessão…</p>
      </section>
    );
  }

    if (!usuario) {
    // Modo "recuperar": só e-mail. Não pedimos senha porque o usuário
    // justamente não a tem — pedir seria humilhação desnecessária.
    if (modo === "recuperar") {
      return (
        <section className="p-3">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">
            Recuperar senha
          </h2>

          <p className="mb-2 text-[10px] leading-relaxed text-neutral-500">
            Digite o e-mail da conta. Enviamos um link para você criar uma nova
            senha. O link vale por cerca de uma hora.
          </p>

          <label className="mb-2 block">
            <span className="text-[11px] text-neutral-400">E-mail da conta</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="mt-1 w-full rounded border border-white/15 bg-[#0f0f12] px-2 py-1 text-xs outline-none focus:border-[#c98a5e]"
            />
          </label>

          <button
            type="button"
            onClick={enviarRecuperacao}
            disabled={ocupado}
            className="w-full rounded border border-[#c98a5e]/60 bg-[#c98a5e]/15 px-3 py-1.5 text-xs text-[#e0a377] hover:bg-[#c98a5e]/25 disabled:opacity-40"
          >
            {ocupado ? "Enviando…" : "Enviar link de redefinição"}
          </button>

          <button
            type="button"
            onClick={() => {
              setModo("entrar");
              setMsgErro(null);
              setMsgOk(null);
            }}
            className="mt-2 w-full text-[11px] text-neutral-400 hover:text-neutral-200"
          >
            Voltar para entrar
          </button>

          <p className="mt-3 text-[10px] leading-relaxed text-neutral-500">
            O e-mail chega do endereço do Firebase, não de um domínio do
            Cambraia. Se não aparecer em cinco minutos, olhe a pasta de spam ou
            lixo eletrônico.
          </p>

          {msgErro && (
            <p className="mt-2 rounded border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] text-red-300">
              {msgErro}
            </p>
          )}
          {msgOk && (
            <p className="mt-2 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-300">
              {msgOk}
            </p>
          )}
        </section>
      );
    }

    return (
      <section className="p-3">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">
          {modo === "criar" ? "Criar conta" : "Entrar"}
        </h2>

        <label className="mb-2 block">
          <span className="text-[11px] text-neutral-400">E-mail</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            className="mt-1 w-full rounded border border-white/15 bg-[#0f0f12] px-2 py-1 text-xs outline-none focus:border-[#c98a5e]"
          />
        </label>

        <label className="mb-2 block">
          <span className="text-[11px] text-neutral-400">Senha</span>
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            autoComplete={modo === "criar" ? "new-password" : "current-password"}
            className="mt-1 w-full rounded border border-white/15 bg-[#0f0f12] px-2 py-1 text-xs outline-none focus:border-[#c98a5e]"
          />
        </label>

        <button
          type="button"
          onClick={entrarOuCriar}
          disabled={ocupado}
          className="w-full rounded border border-[#c98a5e]/60 bg-[#c98a5e]/15 px-3 py-1.5 text-xs text-[#e0a377] hover:bg-[#c98a5e]/25 disabled:opacity-40"
        >
          {ocupado ? "Aguarde…" : modo === "criar" ? "Criar conta" : "Entrar"}
        </button>

        {/* Atalho de recuperação: existe só no modo "entrar".
            Quem está criando conta ainda não tem senha para esquecer. */}
        {modo === "entrar" && (
          <button
            type="button"
            onClick={() => {
              setModo("recuperar");
              setMsgErro(null);
              setMsgOk(null);
            }}
            className="mt-2 w-full text-[11px] text-neutral-400 hover:text-[#e0a377]"
          >
            Esqueci minha senha
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setModo(modo === "criar" ? "entrar" : "criar");
            setMsgErro(null);
            setMsgOk(null);
          }}
          className="mt-2 w-full text-[11px] text-neutral-400 hover:text-neutral-200"
        >
          {modo === "criar"
            ? "Já tenho conta — entrar"
            : "Não tenho conta — criar"}
        </button>

        <p className="mt-3 text-[10px] leading-relaxed text-neutral-500">
          Suas imagens não são enviadas. A nuvem guarda apenas a receita e as
          dimensões do projeto.
        </p>

        {/* Só no modo criar: quem já tem conta uma vez já concordou. */}
        {modo === "criar" && <AvisoLegal />}

        {msgErro && (
          <p className="mt-2 rounded border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] text-red-300">
            {msgErro}
          </p>
        )}
        {msgOk && (
          <p className="mt-2 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-300">
            {msgOk}
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="p-3">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">
        Conta
      </h2>

      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="min-w-0 flex-1 truncate text-[11px] text-neutral-300">
          {usuario.email}
        </span>
        <button
          type="button"
          onClick={sair}
          className="rounded border border-white/15 px-2 py-0.5 text-[10px] hover:bg-white/5"
        >
          Sair
        </button>
      </div>

      <button
        type="button"
        onClick={salvar}
        disabled={ocupado || !prancha}
        className="w-full rounded border border-[#c98a5e]/60 bg-[#c98a5e]/15 px-3 py-1.5 text-xs text-[#e0a377] hover:bg-[#c98a5e]/25 disabled:pointer-events-none disabled:opacity-40"
      >
        {projetoAtualId
          ? "Atualizar projeto na nuvem"
          : "Salvar projeto na nuvem"}
      </button>

      {!prancha && (
        <p className="mt-1 text-[10px] text-neutral-500">
          Abra uma imagem para habilitar o salvamento.
        </p>
      )}

      <div className="mt-3 border-t border-white/10 pt-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
            Meus projetos
          </span>
          <button
            type="button"
            onClick={recarregarLista}
            disabled={carregandoLista}
            className="rounded border border-white/15 px-2 py-0.5 text-[10px] hover:bg-white/5 disabled:opacity-40"
          >
            {carregandoLista ? "…" : "Atualizar"}
          </button>
        </div>

        {projetos.length === 0 && !carregandoLista && (
          <p className="text-[10px] text-neutral-500">
            Nenhum projeto salvo ainda.
          </p>
        )}

        <ul className="space-y-1">
          {projetos.map((p) => (
            <li
              key={p.id}
              className="rounded border border-white/10 bg-white/2 px-2 py-1.5"
            >
              <p className="truncate text-[11px] text-neutral-200">{p.nome}</p>
              <p className="text-[10px] tabular-nums text-neutral-500">
                {p.largura}×{p.altura} · {p.passos}{" "}
                {p.passos === 1 ? "passo" : "passos"}
              </p>
              <div className="mt-1 flex gap-1">
                <button
                  type="button"
                  onClick={() => abrir(p.id)}
                  disabled={ocupado}
                  className="flex-1 rounded border border-white/15 px-2 py-0.5 text-[10px] hover:bg-white/5 disabled:opacity-40"
                >
                  Abrir
                </button>
                <button
                  type="button"
                  onClick={() => apagar(p.id)}
                  disabled={ocupado}
                  className="rounded border border-white/15 px-2 py-0.5 text-[10px] text-neutral-400 hover:text-red-400 disabled:opacity-40"
                >
                  Apagar
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {msgErro && (
        <p className="mt-2 rounded border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] text-red-300">
          {msgErro}
        </p>
      )}
      {msgOk && (
        <p className="mt-2 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-300">
          {msgOk}
        </p>
      )}

      {/* Zona de perigo no fim da aba: existe, mas não convida ao clique. */}
      <div className="mt-4 border-t border-white/10 pt-3">
        <ZonaPerigo
          email={usuario.email ?? ""}
          onConcluida={onContaExcluida}
        />
      </div>
    </section>
  );
}