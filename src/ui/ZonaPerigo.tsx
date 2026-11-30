// src/ui/ZonaPerigo.tsx
"use client";

// Zona de perigo da conta: exclusão definitiva.
//
// Duas travas de propósito, porque não existe desfazer:
//   1. o painel só abre por clique explícito;
//   2. para liberar o botão, é preciso digitar EXCLUIR e a senha.
//
// A senha não é burocracia: o Firebase recusa excluir a conta se o login não
// for recente, e sem a reautenticação o usuário receberia um erro que não
// consegue interpretar.

import { useState } from "react";
import { excluirContaUsuario } from "@/cloud/excluirConta";

type Props = {
  email: string;
  onConcluida: () => void;
};

const PALAVRA = "EXCLUIR";

export default function ZonaPerigo({ email, onConcluida }: Props) {
  const [aberto, setAberto] = useState(false);
  const [senha, setSenha] = useState("");
  const [palavra, setPalavra] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<string | null>(null);

  const palavraCerta = palavra.trim().toUpperCase() === PALAVRA;
  const podeExcluir = palavraCerta && senha.length >= 6 && !ocupado;

  async function executar() {
    setErro(null);
    setOcupado(true);

    const resposta = await excluirContaUsuario(senha);

    setOcupado(false);

    if (!resposta.ok) {
      setErro(resposta.motivo);
      return;
    }

    setSenha("");
    setPalavra("");

    const quantidade = resposta.projetosApagados;
    setResultado(
      quantidade === 0
        ? "Conta excluída. Nenhum projeto estava salvo na nuvem."
        : `Conta excluída e ${quantidade} ${
            quantidade === 1 ? "projeto apagado" : "projetos apagados"
          } da nuvem.`
    );

    onConcluida();
  }

  if (resultado) {
    return (
      <div className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1.5">
        <p className="text-[10px] leading-relaxed text-emerald-300">
          {resultado}
        </p>
      </div>
    );
  }

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="w-full rounded border border-red-500/30 px-3 py-1.5 text-[11px] text-red-400 hover:bg-red-500/10"
      >
        Excluir minha conta
      </button>
    );
  }

  return (
    <div className="rounded border border-red-500/30 bg-red-500/5 p-2">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-red-400">
        Exclusão definitiva
      </p>

      <p className="mb-2 text-[10px] leading-relaxed text-neutral-400">
        Isto apaga <strong className="text-neutral-300">permanentemente</strong>{" "}
        a conta <span className="text-neutral-300">{email}</span>, todos os
        projetos salvos na nuvem e o trabalho guardado neste navegador. Não há
        como desfazer, nem como recuperar depois.
      </p>

      <label className="mb-2 block">
        <span className="text-[10px] text-neutral-400">
          Digite {PALAVRA} para confirmar
        </span>
        <input
          type="text"
          value={palavra}
          onChange={(e) => setPalavra(e.target.value)}
          autoComplete="off"
          placeholder={PALAVRA}
          className="mt-1 w-full rounded border border-white/15 bg-[#0f0f12] px-2 py-1 text-xs outline-none focus:border-red-500/60"
        />
      </label>

      <label className="mb-2 block">
        <span className="text-[10px] text-neutral-400">
          Senha da conta (para confirmar que é você)
        </span>
        <input
          type="password"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          autoComplete="current-password"
          className="mt-1 w-full rounded border border-white/15 bg-[#0f0f12] px-2 py-1 text-xs outline-none focus:border-red-500/60"
        />
      </label>

      <button
        type="button"
        onClick={executar}
        disabled={!podeExcluir}
        className="w-full rounded border border-red-500/60 bg-red-500/20 px-3 py-1.5 text-[11px] text-red-300 hover:bg-red-500/30 disabled:pointer-events-none disabled:opacity-40"
      >
        {ocupado ? "Excluindo…" : "Excluir conta definitivamente"}
      </button>

      <button
        type="button"
        onClick={() => {
          setAberto(false);
          setSenha("");
          setPalavra("");
          setErro(null);
        }}
        disabled={ocupado}
        className="mt-2 w-full text-[10px] text-neutral-400 hover:text-neutral-200 disabled:opacity-40"
      >
        Cancelar
      </button>

      {erro && (
        <p className="mt-2 rounded border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] text-red-300">
          {erro}
        </p>
      )}
    </div>
  );
}