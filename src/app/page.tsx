// src/app/page.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { abrirArquivoDeImagem } from "@/formats/imagem";
import {
  atualizarCamada,
  criarCamada,
  criarPranchaDeImagem,
  AJUSTES_NEUTROS,
} from "@/core/prancha";
import type { Ajustes, Camada, Prancha } from "@/core/prancha";
import {
  adicionarPasso,
  aplicarReceita,
  aplicarReceitaSobreLimpo,
  lerReceita,
  recolocarPasso,
  receitaVazia,
  tirarUltimoPasso,
} from "@/core/receita";
import { descreverPasso } from "@/core/receita";
import type {
  PassoReceita,
  Receita,
  TransformacaoReceita,
} from "@/core/receita";
import {
  guardarFonte,
  limparFontes,
  obterFonte,
  removerFonte,
} from "@/engine/fontes";
import {
  aplicarNitidez,
  esquecerNitidez,
  limparNitidezes,
} from "@/engine/nitidez";
import {
  aplicarCanvasNaMascara,
  inverterMascara,
  limparMascara,
  limparMascaras,
  pintarMascara,
  pintarPoligonoNaMascara,
  removerMascara,
  temMascara,
} from "@/engine/mascaras";
import {
  limparIniciais,
  obterInicial,
  registrarInicial,
  removerInicial,
} from "@/engine/estadoInicial";
import {
  guardarOriginal,
  limparOriginais,
  removerOriginal,
} from "@/engine/originais";
import {
  apagarSessao,
  restaurarSessao,
  salvarSessao,
} from "@/engine/persistencia";
import { extrairImagemColada } from "@/engine/colar";
import { extrairImagemArrastada } from "@/engine/arrastar";
import IndicadorSessao from "@/ui/IndicadorSessao";
import AbasPranchas from "@/ui/AbasPranchas";
import type { AbaVisivel } from "@/ui/AbasPranchas";
import { selecionarPorCor } from "@/engine/varinha";
import { useSessao } from "@/cloud/useSessao";
import Palco from "@/canvas/Palco";
import type { CaixaCamada, Ferramenta, Transformacao } from "@/canvas/Palco";
import {
  caixaEnvolvente,
  pranchaParaLocal,
  normalizarAngulo,
} from "@/canvas/geometria";
import PainelCamadas from "@/ui/PainelCamadas";
import PainelAjustes from "@/ui/PainelAjustes";
import PainelReceita from "@/ui/PainelReceita";
import PainelExportar from "@/ui/PainelExportar";
import PainelLote from "@/ui/PainelLote";
import PainelConta from "@/ui/PainelConta";
import BarraFerramentas from "@/ui/BarraFerramentas";
import PainelFerramenta from "@/ui/PainelFerramenta";
import RodapeLegal from "@/ui/RodapeLegal";

const ACEITOS =
  "image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp";

type Aba = "editar" | "receita" | "exportar" | "lote" | "conta";

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "editar", rotulo: "Editar" },
  { id: "receita", rotulo: "Receita" },
  { id: "exportar", rotulo: "Exportar" },
  { id: "lote", rotulo: "Lote" },
  { id: "conta", rotulo: "Conta" },
];

/**
 * Uma prancha que está aberta mas não em edição.
 * Enquanto a aba está trocada, os dados dela só existem aqui: ela NÃO está
 * duplicada nas variáveis de estado ativo. Essa é a regra que evita as duas
 * versões da mesma prancha divergirem.
 */
interface AbaInativa {
  id: string;
  prancha: Prancha;
  receita: Receita;
  selecionadaId: string | null;
  pilhaRefazer: PassoReceita[];
}

export default function Home() {
  const [prancha, setPrancha] = useState<Prancha | null>(null);
  const [selecionadaId, setSelecionadaId] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aba, setAba] = useState<Aba>("editar");

  const [versao, setVersao] = useState(0);

  const [ferramenta, setFerramenta] = useState<Ferramenta>("navegar");
  const [raioPincel, setRaioPincel] = useState(40);
  const [tolerancia, setTolerancia] = useState(24);
  const [calculando, setCalculando] = useState(false);
  // Painel flutuante de controles da ferramenta. Começa aberto para quem
  // abre o app e já está com uma ferramenta de pintura selecionada.
  const [painelAberto, setPainelAberto] = useState(true);

  const [receita, setReceita] = useState<Receita>(() => receitaVazia());
  // Passos que foram desfeitos e podem ser refeitos.
  // É limpa sempre que o usuário faz uma edição nova — não se refaz
  // um caminho que a pessoa abandonou.
  const [pilhaRefazer, setPilhaRefazer] = useState<PassoReceita[]>([]);

  const [estadoSessao, setEstadoSessao] = useState<
    "inativa" | "salvando" | "salva" | "erro"
  >("inativa");
  const [sessaoSalvaEm, setSessaoSalvaEm] = useState<string | null>(null);
  const [restaurando, setRestaurando] = useState(true);

  // Evita regravar logo após restaurar: a restauração já é o estado atual.
  const ignorarProximaGravacao = useRef(false);

  // Pranchas abertas que não estão em edição neste momento.
  const [abasInativas, setAbasInativas] = useState<AbaInativa[]>([]);

  // Input escondido do botão "+ prancha" das abas. Precisa existir porque
  // um input de arquivo só abre o seletor por clique programático.
  const inputNovaPranchaRef = useRef<HTMLInputElement | null>(null);

  // Impede que dois Ctrl + V rápidos abram duas pranchas ao mesmo tempo.
  // Como a abertura é assíncrona (decodificar a imagem leva tempo), sem esta
  // trava o segundo clique entraria antes do primeiro terminar.
  const colandoRef = useRef(false);

  // Overlay de "solte aqui". Fica em estado porque precisa aparecer e sumir
  // enquanto a pessoa arrasta, antes de soltar.
  const [arrastando, setArrastando] = useState(false);

  // dragenter e dragleave disparam em cada elemento filho por onde o
  // ponteiro passa. Sem contar entradas e saídas, o overlay piscaria
  // dezenas de vezes durante um único arraste.
  const contadorArraste = useRef(0);

  const soltandoRef = useRef(false);

  // Projeto aberto da nuvem que ainda espera a imagem base.
  const [receitaPendente, setReceitaPendente] = useState<Receita | null>(null);

  const { usuario, carregando: carregandoSessao } = useSessao();

  const camadaSelecionada =
    prancha?.camadas.find((c) => c.id === selecionadaId) ?? null;

  // Atalhos de teclado. Ficam no nível da página, então funcionam em
  // qualquer aba do painel — mas nunca enquanto o foco está num campo
  // de texto, senão o Ctrl+Z do navegador seria capturado.
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement | null;
      const digitando =
        alvo?.tagName === "INPUT" ||
        alvo?.tagName === "TEXTAREA" ||
        alvo?.isContentEditable === true;

      if (digitando) return;

      const ctrl = evento.ctrlKey || evento.metaKey;
      if (!ctrl) return;

      const tecla = evento.key.toLowerCase();

      if (tecla === "z" && !evento.shiftKey) {
        evento.preventDefault();
        desfazer();
      } else if ((tecla === "z" && evento.shiftKey) || tecla === "y") {
        evento.preventDefault();
        refazer();
      }
    }

    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prancha, receita, pilhaRefazer]);

  // Colagem com Ctrl + V.
  // A regra central: só intercepto quando existe imagem na área de
  // transferência. Colar texto continua 100% nas mãos do navegador.
  useEffect(() => {
    function aoColar(evento: ClipboardEvent) {
      const alvo = evento.target as HTMLElement | null;
      const digitando =
        alvo?.tagName === "INPUT" ||
        alvo?.tagName === "TEXTAREA" ||
        alvo?.isContentEditable === true;

      // Usuário colando num campo de texto: não é conosco.
      if (digitando) return;

      const resultado = extrairImagemColada(evento.clipboardData);

      // Sem imagem: deixa o navegador fazer o que faria sem o app.
      if (resultado.estado === "sem-imagem") return;

      // Daqui para frente a colagem é nossa. O preventDefault evita que o
      // navegador abra a imagem numa aba nova por cima do app.
      evento.preventDefault();

      if (resultado.estado === "recusado") {
        setErro(resultado.motivo);
        return;
      }

      if (colandoRef.current) {
        setAviso("Já existe uma imagem sendo processada. Aguarde terminar.");
        return;
      }

      colandoRef.current = true;
      setErro(null);

      const tinhaPrancha = prancha !== null;

      // Promise.resolve aceita tanto função síncrona quanto assíncrona.
      // Assim o finally roda nos dois casos e a trava nunca fica presa.
      Promise.resolve(
        tinhaPrancha
          ? adicionarCamada(resultado.arquivo)
          : abrirPrimeiraImagem(resultado.arquivo),
      )
        .then(() => {
          setAviso(
            tinhaPrancha
              ? "Imagem colada adicionada como nova camada."
              : "Imagem colada aberta como prancha.",
          );
        })
        .catch(() => {
          setErro(
            "Não foi possível abrir a imagem colada. Tente copiar de novo.",
          );
        })
        .finally(() => {
          colandoRef.current = false;
        });
    }

    window.addEventListener("paste", aoColar);
    return () => window.removeEventListener("paste", aoColar);
    // prancha entra na lista porque a decisão "prancha nova ou nova camada"
    // depende dela. As funções internas mudam de identidade a cada render,
    // por isso não entram — incluí-las reassinaria o ouvinte sem necessidade.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prancha]);

  // Arrastar e soltar arquivo sobre a janela.
  // Os quatro eventos são nativos e ficam em window: assim funciona tanto
  // sobre o palco quanto sobre os painéis, sem precisar de uma área fixa.
  useEffect(() => {
    // DragEvent.types traz "Files" quando o que vem é arquivo. Texto e link
    // também disparam dragenter — nesses casos não interceptamos nada.
    function temArquivo(evento: DragEvent): boolean {
      const tipos = evento.dataTransfer?.types;
      if (!tipos) return false;
      return Array.from(tipos).includes("Files");
    }

    function aoEntrar(evento: DragEvent) {
      if (!temArquivo(evento)) return;
      evento.preventDefault();
      contadorArraste.current += 1;
      if (contadorArraste.current === 1) setArrastando(true);
    }

    function aoPassar(evento: DragEvent) {
      if (!temArquivo(evento)) return;
      // Sem preventDefault no dragover o navegador NÃO permite soltar e
      // abre o arquivo numa aba nova por cima do app.
      evento.preventDefault();
      if (evento.dataTransfer) evento.dataTransfer.dropEffect = "copy";
    }

    function aoSair(evento: DragEvent) {
      if (!temArquivo(evento)) return;
      contadorArraste.current = Math.max(0, contadorArraste.current - 1);
      if (contadorArraste.current === 0) setArrastando(false);
    }

    function aoSoltar(evento: DragEvent) {
      if (!temArquivo(evento)) return;
      evento.preventDefault();

      contadorArraste.current = 0;
      setArrastando(false);

      const resultado = extrairImagemArrastada(evento.dataTransfer);

      if (resultado.estado === "sem-arquivo") return;

      if (resultado.estado === "recusado") {
        setErro(resultado.motivo);
        return;
      }

      if (soltandoRef.current) {
        setAviso("Já existe uma imagem sendo processada. Aguarde terminar.");
        return;
      }

      soltandoRef.current = true;
      setErro(null);

      const tinhaPrancha = prancha !== null;

      Promise.resolve(
        tinhaPrancha
          ? adicionarCamada(resultado.arquivo)
          : abrirPrimeiraImagem(resultado.arquivo),
      )
        .then(() => {
          const partes = [
            tinhaPrancha
              ? "Imagem solta adicionada como nova camada."
              : "Imagem solta aberta como prancha.",
          ];
          if (resultado.ignorados > 0) {
            partes.push(
              `As outras ${resultado.ignorados} ${
                resultado.ignorados === 1
                  ? "imagem foi ignorada"
                  : "imagens foram ignoradas"
              }. Solte uma por vez.`,
            );
          }
          setAviso(partes.join(" "));
        })
        .catch(() => {
          setErro(
            "Não foi possível abrir a imagem solta. Tente arrastar de novo.",
          );
        })
        .finally(() => {
          soltandoRef.current = false;
        });
    }

    window.addEventListener("dragenter", aoEntrar);
    window.addEventListener("dragover", aoPassar);
    window.addEventListener("dragleave", aoSair);
    window.addEventListener("drop", aoSoltar);

    return () => {
      window.removeEventListener("dragenter", aoEntrar);
      window.removeEventListener("dragover", aoPassar);
      window.removeEventListener("dragleave", aoSair);
      window.removeEventListener("drop", aoSoltar);
    };
    // prancha define "prancha nova ou nova camada" — igual à colagem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prancha]);

  function registrar(passo: PassoReceita) {
    setReceita((atual) => adicionarPasso(atual, passo));
    // Edição nova invalida o futuro que estava guardado.
    setPilhaRefazer([]);
  }

  // A data é gerada dentro de evento de usuário, nunca na renderização.
  // A data é gerada dentro de evento de usuário, nunca na renderização.
  // As dimensões permitem reaplicar a receita em prancha de outro tamanho.
  function novaReceita(nome: string, largura: number, altura: number): Receita {
    return receitaVazia(nome, new Date().toISOString(), { largura, altura });
  }
  function desfazer() {
    if (!prancha) return;

    const { receita: nova, removido } = tirarUltimoPasso(receita);
    if (!removido) {
      setAviso("Não há nada para desfazer.");
      return;
    }

    // Remonta a imagem a partir dos passos que sobraram.
    const resultado = aplicarReceitaSobreLimpo(prancha, nova, (id) =>
      obterInicial(id),
    );

    setReceita(nova);
    setPilhaRefazer((atual) => [...atual, removido]);
    setPrancha(resultado);
    setVersao((v) => v + 1);
    setAviso(`Desfeito: ${descreverPasso(removido)}.`);
    recalcularNitidez(resultado);
  }

  function refazer() {
    if (!prancha) return;

    const passo = pilhaRefazer[pilhaRefazer.length - 1];
    if (!passo) {
      setAviso("Não há nada para refazer.");
      return;
    }

    const nova = recolocarPasso(receita, passo);
    const resultado = aplicarReceitaSobreLimpo(prancha, nova, (id) =>
      obterInicial(id),
    );

    setReceita(nova);
    setPilhaRefazer((atual) => atual.slice(0, -1));
    setPrancha(resultado);
    setVersao((v) => v + 1);
    setAviso(`Refeito: ${descreverPasso(passo)}.`);
    recalcularNitidez(resultado);
  }

  async function gravarSessao() {
    if (!prancha) return;

    const resultado = await salvarSessao({
      ativa: prancha
        ? { id: prancha.id, prancha, receita, selecionadaId, pilhaRefazer }
        : null,
      inativas: abasInativas,
    });

    if (!resultado.ok) {
      setEstadoSessao("erro");
      setErro(
        `Não foi possível salvar no navegador: ${resultado.motivo ?? "motivo desconhecido"}.`,
      );
      return;
    }

    setEstadoSessao("salva");
    setSessaoSalvaEm(resultado.salvoEm ?? null);
  }

    async function descartarSessao() {
    const confirmado = window.confirm(
      "Descartar apaga a prancha atual E o que está guardado no navegador. Não há como desfazer. Continuar?",
    );
    if (!confirmado) return;

    // Uma chamada basta: na versão 3, apagarSessao faz clear() em toda a
    // loja. Chamar duas vezes era resíduo de colagem.
    await apagarSessao();

    // Descartar é o botão de começar do zero: libera TODAS as abas.
    for (const aba of abasInativas) liberarPrancha(aba.prancha);
    if (prancha) liberarPrancha(prancha);

    limparFontes();
    limparNitidezes();
    limparMascaras();
    limparIniciais();
    limparOriginais();

    setAbasInativas([]);
    setPrancha(null);
    setSelecionadaId(null);
    setReceita(receitaVazia());
    setPilhaRefazer([]);
    setSessaoSalvaEm(null);
    setEstadoSessao("inativa");
    setAviso("Sessão descartada. O app voltou ao estado inicial.");
    setVersao((v) => v + 1);
  }

  // Chamada pela exclusão de conta. Faz o mesmo que descartar, mas SEM a
  // pergunta de window.confirm: o usuário já confirmou duas vezes na tela e
  // não faz sentido pedir uma terceira.
  // IMPORTANTE: esta função fica FORA de descartarSessao. Se estiver dentro,
  // o componente não a enxerga e o build falha.
  async function limparAposExclusaoConta() {
    await apagarSessao();

    for (const aba of abasInativas) liberarPrancha(aba.prancha);
    if (prancha) liberarPrancha(prancha);

    limparFontes();
    limparNitidezes();
    limparMascaras();
    limparIniciais();
    limparOriginais();

    setAbasInativas([]);
    setPrancha(null);
    setSelecionadaId(null);
    setReceita(receitaVazia());
    setPilhaRefazer([]);
    setReceitaPendente(null);
    setSessaoSalvaEm(null);
    setEstadoSessao("inativa");
    setAba("editar");
    setAviso(
      "Conta excluída. O trabalho local deste navegador também foi apagado.",
    );
    setVersao((v) => v + 1);
  }
  
  // Restauração: roda uma vez, ao abrir a página.
  // IndexedDB só existe no navegador, então NADA disso pode acontecer
  // durante a renderização — é exatamente a regra que evita o erro de
  // prerender do Next.js que já nos pegou antes.
  useEffect(() => {
    let ativo = true;

    (async () => {
      const resultado = await restaurarSessao();
      if (!ativo) return;

      if (!resultado.ok) {
        if (resultado.motivo === "nada-salvo") {
          setEstadoSessao("inativa");
        } else {
          setEstadoSessao("erro");
          setErro(
            `Não foi possível restaurar a sessão salva: ${resultado.motivo}.`,
          );
        }
        setRestaurando(false);
        return;
      }

      const { sessao } = resultado;

      const ativa =
        sessao.abas.find((a) => a.id === sessao.ativaId) ??
        sessao.abas[0] ??
        null;
      const outras = sessao.abas.filter((a) => a !== ativa);

      ignorarProximaGravacao.current = true;
      setAbasInativas(outras);
      setPrancha(ativa?.prancha ?? null);
      setReceita(ativa?.receita ?? receitaVazia());
      setSelecionadaId(ativa?.selecionadaId ?? null);
      setPilhaRefazer(ativa?.pilhaRefazer ?? []);
      setSessaoSalvaEm(sessao.salvoEm);
      setEstadoSessao("salva");
      setVersao((v) => v + 1);
      setRestaurando(false);

      const partes = [
        `Sessão restaurada: ${sessao.camadasComFonte} ${
          sessao.camadasComFonte === 1 ? "camada" : "camadas"
        }.`,
      ];
      if (sessao.camadasSemFonte > 0) {
        partes.push(
          `${sessao.camadasSemFonte} ${
            sessao.camadasSemFonte === 1 ? "camada ficou" : "camadas ficaram"
          } sem imagem e não ${sessao.camadasSemFonte === 1 ? "aparece" : "aparecem"}.`,
        );
      }
      // Máscaras: anuncia quantas voltaram. Se alguma ficou pelo caminho,
      // o usuário precisa saber AGORA — não quando conferir no olho.
      if (sessao.mascarasGravadas > 0) {
        partes.push(
          `${sessao.mascarasRestauradas} de ${sessao.mascarasGravadas} ${
            sessao.mascarasGravadas === 1
              ? "máscara restaurada"
              : "máscaras restauradas"
          }.`,
        );
      }
      setAviso(partes.join(" "));

      if (ativa) await recalcularNitidez(ativa.prancha);
    })();

    return () => {
      ativo = false;
    };
  }, []);

  // Gravação automática, 1,2 s depois da última alteração.
  // O timer é reiniciado a cada mudança, então um arraste inteiro gera
  // UMA gravação, não uma por quadro.
  useEffect(() => {
    if (restaurando) return;
    if (!prancha) return;

    if (ignorarProximaGravacao.current) {
      ignorarProximaGravacao.current = false;
      return;
    }

    setEstadoSessao("salvando");
    const timer = setTimeout(() => {
      void gravarSessao();
    }, 1200);

    return () => clearTimeout(timer);
    // abasInativas entra na lista: fechar uma aba libera memória e precisa
    // ir para o disco, senão o F5 traria a prancha fechada de volta.
    // abasInativas entra na lista: fechar uma aba libera memória e precisa
    // ir para o disco, senão o F5 traria a prancha fechada de volta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prancha, receita, selecionadaId, restaurando, versao, abasInativas]);

  function indiceDaCamada(id: string): number {
    if (!prancha) return 0;
    const i = prancha.camadas.findIndex((c) => c.id === id);
    return i < 0 ? 0 : i;
  }

  // Lê a transformação atual de uma camada no formato que a Receita usa.
  function transformacaoDe(camada: Camada): TransformacaoReceita {
    return {
      x: camada.x,
      y: camada.y,
      escalaX: camada.escalaX,
      escalaY: camada.escalaY,
      angulo: camada.angulo,
    };
  }

  function registrarTransformacao(
    camadaId: string,
    de: TransformacaoReceita,
    para: TransformacaoReceita,
  ) {
    registrar({
      tipo: "transformacao",
      camada: indiceDaCamada(camadaId),
      de: { ...de },
      para: { ...para },
    });
  }

  /** Recalcula a nitidez de todas as camadas que pedem (worker é assíncrono). */
  async function recalcularNitidez(alvo: Prancha) {
    setCalculando(true);
    for (const camada of alvo.camadas) {
      // Esquece SEMPRE, mesmo quando a nitidez agora é zero.
      // Sem esta linha, desfazer um passo de nitidez não teria efeito visível.
      esquecerNitidez(camada.id);
      if (camada.ajustes.nitidez > 0) {
        await aplicarNitidez(camada.id, camada.ajustes.nitidez);
      }
    }
    setCalculando(false);
    setVersao((v) => v + 1);
  }

  /** Apaga dos registros tudo o que pertence a uma prancha. */
  function liberarPrancha(alvo: Prancha) {
    for (const camada of alvo.camadas) {
      removerFonte(camada.id);
      removerMascara(camada.id);
      esquecerNitidez(camada.id);
      removerInicial(camada.id);
      removerOriginal(camada.id);
    }
  }

  /** Guarda a prancha em edição na lista e devolve a lista atualizada. */
  function encaixotarAtiva(): AbaInativa[] {
    if (!prancha) return abasInativas;

    const atual: AbaInativa = {
      id: prancha.id,
      prancha,
      receita,
      selecionadaId,
      pilhaRefazer,
    };

    return [...abasInativas.filter((a) => a.id !== prancha.id), atual];
  }

  function trocarAba(id: string) {
    if (!prancha) return;
    if (id === prancha.id) return;

    const alvo = abasInativas.find((a) => a.id === id);
    if (!alvo) return;

    const restantes = encaixotarAtiva().filter((a) => a.id !== id);

    setAbasInativas(restantes);
    setPrancha(alvo.prancha);
    setReceita(alvo.receita);
    setSelecionadaId(alvo.selecionadaId);
    setPilhaRefazer(alvo.pilhaRefazer);
    setVersao((v) => v + 1);
    setErro(null);
    setAviso(`Aba “${alvo.prancha.nome}” aberta.`);

    // A nitidez não é salva: recalculamos para a prancha que entrou em cena,
    // senão ela apareceria sem o tratamento que ficou pendente.
    void recalcularNitidez(alvo.prancha);
  }

  function fecharAba(id: string) {
    const totalDePranchas = abasInativas.length + (prancha ? 1 : 0);

    // Fechar a única aba é o mesmo que descartar tudo — e descartar pede
    // confirmação, então delegamos em vez de fechar em silêncio.
    if (totalDePranchas <= 1) {
      void descartarSessao();
      return;
    }

    const ehAtiva = prancha?.id === id;
    const alvo = ehAtiva
      ? prancha
      : (abasInativas.find((a) => a.id === id)?.prancha ?? null);

    if (!alvo) return;

    liberarPrancha(alvo);

    if (!ehAtiva) {
      setAbasInativas(abasInativas.filter((a) => a.id !== id));
      setAviso(`Prancha “${alvo.nome}” fechada.`);
      return;
    }

    const restantes = abasInativas.filter((a) => a.id !== id);
    const proxima = restantes[restantes.length - 1] ?? null;

    if (proxima) {
      setAbasInativas(restantes.filter((a) => a.id !== proxima.id));
      setPrancha(proxima.prancha);
      setReceita(proxima.receita);
      setSelecionadaId(proxima.selecionadaId);
      setPilhaRefazer(proxima.pilhaRefazer);
      setVersao((v) => v + 1);
      setAviso(`Prancha fechada. Aberta “${proxima.prancha.nome}”.`);
      void recalcularNitidez(proxima.prancha);
      return;
    }

    setAbasInativas([]);
    setPrancha(null);
    setSelecionadaId(null);
    setReceita(receitaVazia());
    setPilhaRefazer([]);
    setVersao((v) => v + 1);
    setAviso("Última prancha fechada.");
  }

  async function abrirPrimeiraImagem(arquivo: File) {
    if (!arquivo) return;
    setErro(null);
    setAviso(null);
    setOcupado(true);
    const resultado = await abrirArquivoDeImagem(arquivo);
    setOcupado(false);

    if (!resultado.ok) {
      setErro(resultado.motivo);
      return;
    }

    // Não limpamos mais os registros globais: eles guardam os pixels de
    // TODAS as pranchas abertas, indexados por id de camada. Limpar aqui
    // apagaria as abas que continuam abertas.
    // Se havia uma prancha em edição, ela vai para a lista de abas.
    if (prancha) {
      setAbasInativas(encaixotarAtiva());
    }

    const nova = criarPranchaDeImagem(
      resultado.nome,
      resultado.largura,
      resultado.altura,
    );
    const base = nova.camadas[0];
    guardarFonte(base.id, resultado.bitmap);
    guardarOriginal(base.id, arquivo);
    registrarInicial(base.id, transformacaoDe(base));

    setSelecionadaId(base.id);
    setFerramenta("navegar");

    // Havia um projeto da nuvem esperando imagem: aplica a receita agora.
    if (receitaPendente) {
      const {
        prancha: comReceita,
        aplicados,
        ignorados,
      } = aplicarReceita(nova, receitaPendente);

      setPrancha(comReceita);
      setReceita(receitaPendente);
      setReceitaPendente(null);
      setAba("receita");
      setVersao((v) => v + 1);

      await recalcularNitidez(comReceita);

      const partes = [
        `Projeto aberto: receita aplicada em ${aplicados} ${
          aplicados === 1 ? "camada" : "camadas"
        }.`,
      ];
      if (ignorados > 0) {
        partes.push(
          `${ignorados} ${
            ignorados === 1
              ? "camada da receita não existe"
              : "camadas da receita não existem"
          } nesta imagem e ${ignorados === 1 ? "foi ignorada" : "foram ignoradas"}.`,
        );
      }
      setAviso(partes.join(" "));
      return;
    }

    setPrancha(nova);
    setReceita(novaReceita(nova.nome, nova.largura, nova.altura));
    setPilhaRefazer([]);
    setAba("editar");
    setVersao((v) => v + 1);
  }

  async function adicionarCamada(arquivo: File) {
    if (!arquivo || !prancha) return;

    setErro(null);
    setAviso(null);
    setOcupado(true);
    const resultado = await abrirArquivoDeImagem(arquivo);
    setOcupado(false);

    if (!resultado.ok) {
      setErro(resultado.motivo);
      return;
    }

    const camada = criarCamada(resultado.nome);
    const encaixe = Math.min(
      1,
      prancha.largura / resultado.largura,
      prancha.altura / resultado.altura,
    );

    guardarFonte(camada.id, resultado.bitmap);
    guardarOriginal(camada.id, arquivo);

    setPrancha({
      ...prancha,
      camadas: [
        ...prancha.camadas,
        { ...camada, escalaX: encaixe, escalaY: encaixe },
      ],
    });
    setSelecionadaId(camada.id);
  }

  function alternarVisivel(id: string) {
    if (!prancha) return;
    const camada = prancha.camadas.find((c) => c.id === id);
    if (!camada) return;

    setPrancha(atualizarCamada(prancha, id, { visivel: !camada.visivel }));
    registrar({
      tipo: "visibilidade",
      camada: indiceDaCamada(id),
      de: camada.visivel,
      para: !camada.visivel,
    });
  }

  function alterarOpacidade(id: string, opacidade: number) {
    if (!prancha) return;
    const camada = prancha.camadas.find((c) => c.id === id);
    if (!camada || camada.opacidade === opacidade) return;

    setPrancha(atualizarCamada(prancha, id, { opacidade }));
    registrar({
      tipo: "opacidade",
      camada: indiceDaCamada(id),
      de: camada.opacidade,
      para: opacidade,
    });
  }

  function removerCamada(id: string) {
    if (!prancha) return;
    if (prancha.camadas.length <= 1) {
      setErro("A prancha precisa de pelo menos uma camada.");
      return;
    }

    removerFonte(id);
    removerMascara(id);
    esquecerNitidez(id);
    removerInicial(id);
    removerOriginal(id);

    const restantes = prancha.camadas.filter((c) => c.id !== id);
    setPrancha({ ...prancha, camadas: restantes });

    if (selecionadaId === id) {
      setSelecionadaId(restantes[restantes.length - 1]?.id ?? null);
    }
    setVersao((v) => v + 1);
  }

  async function alterarAjuste(campo: keyof Ajustes, valor: number) {
    if (!prancha || !camadaSelecionada) return;

    const anterior = camadaSelecionada.ajustes[campo];
    if (anterior === valor) return;

    const ajustes = { ...camadaSelecionada.ajustes, [campo]: valor };
    setPrancha(atualizarCamada(prancha, camadaSelecionada.id, { ajustes }));

    registrar({
      tipo: "ajuste",
      camada: indiceDaCamada(camadaSelecionada.id),
      campo,
      de: anterior,
      para: valor,
    });

    if (campo === "nitidez") {
      setCalculando(true);
      const resultado = await aplicarNitidez(camadaSelecionada.id, valor);
      setCalculando(false);

      if (resultado === "erro") {
        setErro(
          "Não foi possível calcular a nitidez. Tente um valor menor ou recarregue a página.",
        );
      }
      setVersao((v) => v + 1);
    }
  }

  function zerarAjustes() {
    if (!prancha || !camadaSelecionada) return;

    const id = camadaSelecionada.id;
    const indice = indiceDaCamada(id);

    (Object.keys(AJUSTES_NEUTROS) as (keyof Ajustes)[]).forEach((campo) => {
      const anterior = camadaSelecionada.ajustes[campo];
      if (anterior !== AJUSTES_NEUTROS[campo]) {
        registrar({
          tipo: "ajuste",
          camada: indice,
          campo,
          de: anterior,
          para: AJUSTES_NEUTROS[campo],
        });
      }
    });

    setPrancha(
      atualizarCamada(prancha, id, { ajustes: { ...AJUSTES_NEUTROS } }),
    );
    esquecerNitidez(id);
    setVersao((v) => v + 1);
  }

  function pintar(
    camadaId: string,
    x: number,
    y: number,
    raio: number,
    modo: "ocultar" | "revelar",
    anterior: { x: number; y: number } | null,
  ) {
    const fonte = obterFonte(camadaId);
    if (!fonte) return;

    pintarMascara(
      camadaId,
      fonte.width,
      fonte.height,
      x,
      y,
      raio,
      modo,
      anterior,
    );
    setVersao((v) => v + 1);
  }

  function limparMascaraDaCamada() {
    if (!camadaSelecionada) return;
    limparMascara(camadaSelecionada.id);
    setVersao((v) => v + 1);
  }

  // Converte um ponto da prancha para dentro da imagem da camada.
  // A máscara é do tamanho da imagem original, não da prancha.
  // Converte um ponto da prancha em pixel da imagem da camada,
  // respeitando escala E rotação. Sem a rotação aqui, o pincel, o laço,
  // o retângulo e a varinha cairiam no lugar errado em camada girada.
  function paraCamada(
    camada: {
      x: number;
      y: number;
      escalaX: number;
      escalaY: number;
      angulo: number;
    },
    fonte: { width: number; height: number },
    ponto: { x: number; y: number },
  ) {
    const geometria = {
      x: camada.x,
      y: camada.y,
      largura: fonte.width * camada.escalaX,
      altura: fonte.height * camada.escalaY,
      angulo: camada.angulo,
    };

    const local = pranchaParaLocal(ponto, geometria);

    return {
      x: local.x / camada.escalaX,
      y: local.y / camada.escalaY,
    };
  }

  function aplicarPoligono(pontos: { x: number; y: number }[]) {
    if (!camadaSelecionada) return;
    const fonte = obterFonte(camadaSelecionada.id);
    if (!fonte) return;

    const locais = pontos.map((p) => paraCamada(camadaSelecionada, fonte, p));
    pintarPoligonoNaMascara(
      camadaSelecionada.id,
      fonte.width,
      fonte.height,
      locais,
    );
    setVersao((v) => v + 1);
  }

  function aplicarRetangulo(
    x: number,
    y: number,
    largura: number,
    altura: number,
  ) {
    if (!camadaSelecionada) return;
    const fonte = obterFonte(camadaSelecionada.id);
    if (!fonte) return;

    // O retângulo desenhado na tela é reto em relação à PRANCHA. Numa camada
    // girada ele vira um quadrilátero no espaço interno dela — por isso os
    // quatro cantos são convertidos um a um e pintados como polígono.
    const cantos = [
      { x, y },
      { x: x + largura, y },
      { x: x + largura, y: y + altura },
      { x, y: y + altura },
    ].map((p) => paraCamada(camadaSelecionada, fonte, p));

    pintarPoligonoNaMascara(
      camadaSelecionada.id,
      fonte.width,
      fonte.height,
      cantos,
    );
    setVersao((v) => v + 1);
  }

  function aplicarVarinha(x: number, y: number) {
    if (!prancha || !camadaSelecionada) return;

    const fonte = obterFonte(camadaSelecionada.id);
    if (!fonte) return;

    const dentro = paraCamada(camadaSelecionada, fonte, { x, y });
    const px = Math.round(dentro.x);
    const py = Math.round(dentro.y);

    const resultado = selecionarPorCor(fonte, px, py, tolerancia);

    if (!resultado.ok || !resultado.canvas) {
      setErro(resultado.motivo ?? "Não foi possível selecionar.");
      return;
    }

    setErro(null);
    aplicarCanvasNaMascara(
      camadaSelecionada.id,
      fonte.width,
      fonte.height,
      resultado.canvas,
    );
    setVersao((v) => v + 1);
    setAviso(
      `Varinha: ${resultado.selecionados ?? 0} pixels apagados. Se apagou o que queria manter, clique em Inverter.`,
    );
  }

  function inverterMascaraDaCamada() {
    if (!camadaSelecionada) return;

    if (!temMascara(camadaSelecionada.id)) {
      setErro("Esta camada ainda não tem máscara para inverter.");
      return;
    }

    inverterMascara(camadaSelecionada.id);
    setVersao((v) => v + 1);
  }

  function transformarCamada(camadaId: string, dados: Transformacao) {
    if (!prancha) return;

    // Ignora chamadas sem mudança real: o arraste dispara dezenas de eventos
    // por segundo e cada um provocaria uma recomposição completa da prancha.
    const atual = prancha.camadas.find((c) => c.id === camadaId);
    if (
      atual &&
      atual.x === dados.x &&
      atual.y === dados.y &&
      atual.escalaX === dados.escalaX &&
      atual.escalaY === dados.escalaY &&
      atual.angulo === dados.angulo
    ) {
      return;
    }

    setPrancha(atualizarCamada(prancha, camadaId, dados));
  }

  function encaixarNaPrancha() {
    if (!prancha || !camadaSelecionada) return;

    const fonte = obterFonte(camadaSelecionada.id);
    if (!fonte || fonte.width === 0 || fonte.height === 0) return;

    // A camada girada ocupa mais espaço que a caixa reta. Encaixar pela
    // caixa reta deixaria os cantos transbordando a prancha.
    const envolvente = caixaEnvolvente(
      fonte.width,
      fonte.height,
      camadaSelecionada.angulo,
    );

    const escala = Math.min(
      1,
      prancha.largura / envolvente.largura,
      prancha.altura / envolvente.altura,
    );

    const largura = fonte.width * escala;
    const altura = fonte.height * escala;

    const de = transformacaoDe(camadaSelecionada);
    const para: TransformacaoReceita = {
      x: (prancha.largura - largura) / 2,
      y: (prancha.altura - altura) / 2,
      escalaX: escala,
      escalaY: escala,
      angulo: camadaSelecionada.angulo,
    };

    transformarCamada(camadaSelecionada.id, para);
    registrarTransformacao(camadaSelecionada.id, de, para);
    setVersao((v) => v + 1);
    setAviso("Camada reencaixada no centro da prancha.");
  }

  // Clique numa ferramenta da trilha:
  // - ferramenta diferente → troca e abre o painel da nova;
  // - a mesma ferramenta → alterna o painel (abre se fechado, fecha se aberto).
  // Isso evita ter de procurar um botão "fechar" só para liberar a view.
  function escolherFerramenta(nova: Ferramenta) {
    if (nova === ferramenta) {
      setPainelAberto((aberto) => !aberto);
      return;
    }

    setFerramenta(nova);
    setPainelAberto(true);
  }

  function alterarAngulo(valor: number) {
    if (!prancha || !camadaSelecionada) return;

    const novo = normalizarAngulo(valor);
    if (novo === camadaSelecionada.angulo) return;

    const de = transformacaoDe(camadaSelecionada);
    const para = { ...de, angulo: novo };

    setPrancha(
      atualizarCamada(prancha, camadaSelecionada.id, { angulo: novo }),
    );
    registrarTransformacao(camadaSelecionada.id, de, para);
  }

  async function importarReceita(texto: string) {
    if (!prancha) {
      setErro("Abra uma imagem antes de aplicar uma receita.");
      return;
    }

    setErro(null);
    setAviso(null);

    const leitura = lerReceita(texto);
    if (!leitura.ok) {
      setErro(leitura.motivo);
      return;
    }

    const {
      prancha: nova,
      aplicados,
      ignorados,
    } = aplicarReceita(prancha, leitura.receita);

    setPrancha(nova);
    setReceita(leitura.receita);
    setVersao((v) => v + 1);

    await recalcularNitidez(nova);

    const partes = [
      `Receita aplicada: ${aplicados} ${
        aplicados === 1 ? "camada" : "camadas"
      } ajustada${aplicados === 1 ? "" : "s"}.`,
    ];
    if (ignorados > 0) {
      partes.push(
        `${ignorados} camada${ignorados === 1 ? "" : "s"} da receita não existe${
          ignorados === 1 ? "" : "m"
        } nesta prancha e ${ignorados === 1 ? "foi ignorada" : "foram ignoradas"}.`,
      );
    }
    setAviso(partes.join(" "));
  }

  // Chamado pelo painel de conta ao abrir um projeto da nuvem.
  function abrirProjetoDaNuvem(rec: Receita, nome: string) {
    setReceitaPendente(rec);
    setAviso(
      `Projeto "${nome}" aberto. Escolha a imagem base em "Abrir imagem" para aplicar a receita salva.`,
    );
    setAba("editar");
  }

  // Caixa da camada selecionada em coordenadas da prancha.
  // Calculada a cada render: obterFonte devolve os pixels reais da camada,
  // que o palco não conhece (ele só recebe a prancha e a versão).
  const caixaCamada: CaixaCamada | null = (() => {
    if (!camadaSelecionada) return null;
    const fonte = obterFonte(camadaSelecionada.id);
    if (!fonte) return null;

    return {
      x: camadaSelecionada.x,
      y: camadaSelecionada.y,
      largura: fonte.width * camadaSelecionada.escalaX,
      altura: fonte.height * camadaSelecionada.escalaY,
      angulo: camadaSelecionada.angulo,
    };
  })();

  // Caixas das OUTRAS camadas visíveis: são as referências do ímã.
  // Camada oculta não entra porque o usuário não a vê — grudar numa linha
  // invisível confunde mais do que ajuda.
  const caixasReferencia: CaixaCamada[] = (() => {
    if (!prancha) return [];

    const lista: CaixaCamada[] = [];
    for (const camada of prancha.camadas) {
      if (camada.id === selecionadaId) continue;
      if (!camada.visivel) continue;

      const fonte = obterFonte(camada.id);
      if (!fonte) continue;

      lista.push({
        x: camada.x,
        y: camada.y,
        largura: fonte.width * camada.escalaX,
        altura: fonte.height * camada.escalaY,
      });
    }
    return lista;
  })();

  const camadaTemMascara = camadaSelecionada
    ? temMascara(camadaSelecionada.id)
    : false;

  // Lista que a faixa de abas desenha: a ativa primeiro, depois as dormindo.
  const abasVisiveis: AbaVisivel[] = (() => {
    const lista: AbaVisivel[] = [];

    if (prancha) {
      lista.push({ id: prancha.id, nome: prancha.nome, ativa: true });
    }
    for (const aba of abasInativas) {
      lista.push({ id: aba.id, nome: aba.prancha.nome, ativa: false });
    }

    return lista;
  })();

  return (
    <div className="flex h-screen w-screen flex-col bg-[#141417] text-neutral-200">
      <header className="flex flex-wrap items-center gap-4 border-b border-white/10 px-4 py-3">
        <span className="text-sm font-semibold tracking-wide text-[#c98a5e]">
          CAMBRAIA
        </span>

        <div className="flex overflow-hidden rounded border border-white/15">
          <button
            type="button"
            onClick={desfazer}
            disabled={!prancha || receita.passos.length === 0}
            title="Desfazer (Ctrl + Z)"
            className="px-2 py-1 text-sm hover:bg-white/5 disabled:pointer-events-none disabled:opacity-30"
          >
            ↶
          </button>
          <button
            type="button"
            onClick={refazer}
            disabled={!prancha || pilhaRefazer.length === 0}
            title="Refazer (Ctrl + Shift + Z)"
            className="border-l border-white/15 px-2 py-1 text-sm hover:bg-white/5 disabled:pointer-events-none disabled:opacity-30"
          >
            ↷
          </button>
        </div>

        {/* O indicador de sessão fica FORA do label: dentro dele, clicar em
            "Descartar" ou "Salvar agora" também abriria o seletor de arquivo,
            porque em HTML todo clique dentro de um <label> ativa o <input>
            que ele contém. */}
        <IndicadorSessao
          estado={estadoSessao}
          salvoEm={sessaoSalvaEm}
          temPrancha={prancha !== null}
          onSalvarAgora={() => {
            void gravarSessao();
          }}
          onDescartar={() => {
            void descartarSessao();
          }}
        />

        {/* Com prancha aberta este botão some: a porta para outra prancha
            passou a ser o "+ prancha" da faixa de abas, e a porta para outra
            camada é o "+ Camada" do painel Camadas. Um lugar para cada ação. */}
        <label
          className={`cursor-pointer rounded border border-white/15 px-3 py-1.5 text-sm hover:bg-white/5 ${
            prancha ? "hidden" : ""
          }`}
        >
          Abrir imagem
          <input
            type="file"
            accept={ACEITOS}
            onChange={(e) => {
              // O evento morre aqui: extraímos o arquivo e limpamos o campo.
              // Limpar é obrigatório porque, sem isso, escolher o MESMO
              // arquivo duas vezes seguidas não dispara o onChange.
              const escolhido = e.target.files?.[0];
              e.target.value = "";
              if (escolhido) void abrirPrimeiraImagem(escolhido);
            }}
            className="hidden"
          />
        </label>

        <label
          className={`cursor-pointer rounded border border-white/15 px-3 py-1.5 text-sm hover:bg-white/5 ${
            prancha ? "" : "pointer-events-none opacity-40"
          }`}
        >
          + Camada
          <input
            type="file"
            accept={ACEITOS}
            onChange={(e) => {
              const escolhido = e.target.files?.[0];
              e.target.value = "";
              if (escolhido) void adicionarCamada(escolhido);
            }}
            className="hidden"
            disabled={!prancha}
          />
        </label>

        {ocupado && <span className="text-xs text-neutral-400">Abrindo…</span>}

        <div className="ml-auto flex items-center gap-3">
          <span className="max-w-60 truncate text-xs text-neutral-400">
            {prancha
              ? `${prancha.nome} · ${prancha.largura}×${prancha.altura} px · ${prancha.camadas.length} ${
                  prancha.camadas.length === 1 ? "camada" : "camadas"
                }`
              : ""}
          </span>
          <span className="max-w-40 truncate text-[11px] text-neutral-500">
            {" "}
            {usuario ? usuario.email : ""}
          </span>
        </div>
      </header>

      {receitaPendente && (
        <div className="flex items-center justify-between border-b border-sky-500/30 bg-sky-500/10 px-4 py-2 text-sm text-sky-300">
          <span>
            Projeto da nuvem aguardando imagem. Clique em Abrir imagem para
            aplicar a receita salva.
          </span>
          <button
            type="button"
            onClick={() => {
              setReceitaPendente(null);
              setAviso(null);
            }}
            className="text-xs text-sky-400 hover:text-sky-200"
          >
            cancelar
          </button>
        </div>
      )}

      {erro && (
        <div className="flex items-center justify-between border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">
          <span>{erro}</span>
          <button
            type="button"
            onClick={() => setErro(null)}
            className="text-xs text-red-400 hover:text-red-200"
          >
            fechar
          </button>
        </div>
      )}

      {aviso && (
        <div className="flex items-center justify-between border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300">
          <span>{aviso}</span>
          <button
            type="button"
            onClick={() => setAviso(null)}
            className="text-xs text-emerald-400 hover:text-emerald-200"
          >
            fechar
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {prancha && (
          <BarraFerramentas
            ferramenta={ferramenta}
            // Passa pela função que também decide o painel. Sem isso, clicar
            // na ferramenta não abriria nem fecharia nada.
            onFerramenta={escolherFerramenta}
            onLimparMascara={limparMascaraDaCamada}
            onInverterMascara={inverterMascaraDaCamada}
            temMascara={camadaTemMascara}
            calculando={calculando}
          />
        )}

        {/* Coluna do palco: abas em cima, área de desenho embaixo.
        Sem esta div, as abas entram na linha horizontal do layout e
        viram uma coluna à esquerda do palco. */}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <AbasPranchas
            abas={abasVisiveis}
            onTrocar={trocarAba}
            onFechar={fecharAba}
            onNova={() => inputNovaPranchaRef.current?.click()}
          />

          <input
            ref={inputNovaPranchaRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const escolhido = e.target.files?.[0];
              e.target.value = "";
              if (escolhido) void abrirPrimeiraImagem(escolhido);
            }}
          />

          <Palco
            key={prancha?.id ?? "sem-prancha"}
            prancha={prancha}
            versao={versao}
            ferramenta={ferramenta}
            raioPincel={raioPincel}
            camadaAtivaId={selecionadaId}
            caixaCamada={caixaCamada}
            caixasReferencia={caixasReferencia}
            onPintar={pintar}
            onPoligono={aplicarPoligono}
            onRetangulo={aplicarRetangulo}
            onVarinha={aplicarVarinha}
            onTransformar={transformarCamada}
            onTransformacaoFinalizada={registrarTransformacao}
          />

          {/* Painel flutuante por cima do palco. Fica depois do Palco no DOM
              para receber o clique antes dele quando se sobrepõem. */}
          {prancha && painelAberto && (
            <PainelFerramenta
              ferramenta={ferramenta}
              raioPincel={raioPincel}
              onRaio={setRaioPincel}
              tolerancia={tolerancia}
              onTolerancia={setTolerancia}
              angulo={camadaSelecionada ? camadaSelecionada.angulo : 0}
              onAngulo={alterarAngulo}
              onFerramenta={setFerramenta}
              onEncaixar={encaixarNaPrancha}
              temCamada={camadaSelecionada !== null}
              onFechar={() => setPainelAberto(false)}
            />
          )}
        </div>
        <aside className="flex w-80 shrink-0 flex-col overflow-hidden border-l border-white/10">
          <nav className="flex shrink-0 border-b border-white/10">
            {ABAS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setAba(item.id)}
                className={`flex-1 px-0.5 py-2 text-[10px] ${
                  aba === item.id
                    ? "border-b-2 border-[#c98a5e] text-[#e0a377]"
                    : "text-neutral-400 hover:bg-white/5"
                }`}
              >
                {item.rotulo}
              </button>
            ))}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {aba === "editar" &&
              (prancha ? (
                <>
                  <PainelCamadas
                    prancha={prancha}
                    selecionadaId={selecionadaId}
                    onSelecionar={setSelecionadaId}
                    onAlternarVisivel={alternarVisivel}
                    onOpacidade={alterarOpacidade}
                    onRemover={removerCamada}
                  />
                  <PainelAjustes
                    camada={camadaSelecionada}
                    onAjuste={alterarAjuste}
                    onZerar={zerarAjustes}
                  />
                </>
              ) : (
                <p className="p-3 text-xs text-neutral-500">
                  Abra uma imagem para começar.
                </p>
              ))}

            {aba === "receita" &&
              (prancha ? (
                <PainelReceita
                  prancha={prancha}
                  receita={receita}
                  onImportar={importarReceita}
                  onLimpar={() =>
                    setReceita(
                      novaReceita(
                        prancha.nome,
                        prancha.largura,
                        prancha.altura,
                      ),
                    )
                  }
                />
              ) : (
                <p className="p-3 text-xs text-neutral-500">
                  Abra uma imagem para ver a receita.
                </p>
              ))}

            {aba === "exportar" &&
              (prancha ? (
                <PainelExportar prancha={prancha} ativo={aba === "exportar"} />
              ) : (
                <p className="p-3 text-xs text-neutral-500">
                  Abra uma imagem para exportar.
                </p>
              ))}

            {aba === "lote" && <PainelLote receita={receita} />}

            {aba === "conta" && (
              <PainelConta
                usuario={usuario}
                carregando={carregandoSessao}
                prancha={prancha}
                receita={receita}
                onAbrirProjeto={abrirProjetoDaNuvem}
                onContaExcluida={() => {
                  void limparAposExclusaoConta();
                }}
              />
            )}
          </div>
            <RodapeLegal />
        </aside>
      </div>

      {/* Overlay de recebimento. pointer-events-none é obrigatório: com
          eventos de ponteiro ativos, ele mesmo receberia o "drop" e o
          navegador nunca entregaria o arquivo ao ouvinte de window. */}
      {arrastando && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center bg-[#141417]/70">
          <div className="rounded-lg border-2 border-dashed border-[#c98a5e] px-10 py-8 text-center">
            <p className="text-sm font-medium text-[#e0a377]">
              Solte a imagem aqui
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              {prancha
                ? "Entra como nova camada na prancha atual."
                : "Abre como prancha nova."}
            </p>
          </div>
        </div>
      )}

    </div>
  );
}
