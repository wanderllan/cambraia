// src/legal/privacidade.ts
// ATENÇÃO: os campos entre colchetes são para preencher.
// Ao corrigir aqui, corrija também Politica-de-Privacidade-Cambraia.docx.

import type { DocumentoLegal } from "@/legal/documento";

export const PRIVACIDADE: DocumentoLegal = {
  titulo: "Política de Privacidade",
  atualizadoEm: "29 de novembro de 2026",
  texto: `
## 1. Quem somos

1.1. O Cambraia ("Plataforma") é uma aplicação web de edição de imagens operada por [RAZÃO SOCIAL OU NOME COMPLETO], inscrita no CNPJ/CPF sob nº [CNPJ OU CPF], com sede em [ENDEREÇO COMPLETO], que atua como controladora dos dados pessoais tratados na forma da Lei nº 13.709/2018 (LGPD).

1.2. Contato do controlador e do encarregado: [E-MAIL DE CONTATO] e [E-MAIL DO ENCARREGADO].

## 2. Princípio geral: as imagens não saem do seu dispositivo

2.1. O Cambraia processa imagens no próprio navegador do Usuário. As imagens editadas não são transmitidas, armazenadas ou visualizadas pela Plataforma.

2.2. As imagens, as camadas, as máscaras e o trabalho em andamento ficam no armazenamento local do navegador (IndexedDB) do dispositivo do Usuário.

2.3. A única informação enviada aos servidores da Plataforma, quando o Usuário escolhe salvar um projeto, é a receita de edição (instruções técnicas), o nome e as dimensões do projeto.

## 3. Quais dados tratamos

| Dado | Para que serve | Base legal (LGPD) | Onde fica | Por quanto tempo |
| Endereço de e-mail | Identificar a Conta e permitir acesso, recuperação de senha e comunicação sobre o serviço | Execução de contrato (art. 7º, V) | Firebase Authentication (Google) | Enquanto a Conta existir |
| Senha | Autenticar o acesso. É armazenada de forma criptografada pelo provedor; a Plataforma não tem acesso ao seu conteúdo | Execução de contrato (art. 7º, V) | Firebase Authentication (Google) | Enquanto a Conta existir |
| Receita de edição, nome e dimensões do projeto | Permitir salvar e reabrir projetos na nuvem | Execução de contrato (art. 7º, V) | Firebase Firestore (Google) | Até a exclusão do projeto ou da Conta |
| Identificador da Conta vinculado a cada projeto | Garantir que cada Usuário acesse apenas os próprios projetos | Execução de contrato (art. 7º, V) e segurança (art. 7º, IX) | Firebase Firestore (Google) | Até a exclusão do projeto ou da Conta |
| Imagens, camadas e máscaras | Editar a imagem no navegador | Não há tratamento pela Plataforma: os dados permanecem sob controle do Usuário | IndexedDB do navegador do Usuário | Até o Usuário limpar os dados ou descartar a sessão |

## 4. Dados que não coletamos

4.1. A Plataforma não coleta nome civil, CPF, telefone, endereço, data de nascimento, dados de pagamento, localização, contatos ou dados biométricos.

4.2. A Plataforma não utiliza ferramentas de análise de audiência, rastreadores de publicidade ou cookies de terceiros.

4.3. A Plataforma não acessa outras abas, outros arquivos do dispositivo ou a área de transferência além do momento em que o Usuário executa a ação de colar.

## 5. Cookies e armazenamento local

5.1. A Plataforma utiliza armazenamento local do navegador (IndexedDB) para guardar a sessão de trabalho e permitir a recuperação do trabalho após recarregar a página.

5.2. O provedor de autenticação pode utilizar cookies estritamente necessários para manter a sessão do Usuário ativa.

5.3. Não são utilizados cookies de publicidade, de perfilamento ou de compartilhamento com terceiros.

5.4. O Usuário pode apagar esses dados a qualquer momento pelas configurações do navegador, ciente de que isso elimina o trabalho salvo localmente.

## 6. Compartilhamento com terceiros

6.1. A Plataforma utiliza os seguintes operadores, que tratam dados em seu nome:

| Operador | Finalidade | Dados envolvidos |
| Google LLC — Firebase Authentication | Autenticação de Contas e envio de e-mails de redefinição de senha | Endereço de e-mail e senha criptografada |
| Google LLC — Cloud Firestore | Armazenamento dos projetos na nuvem | Receita de edição, nome, dimensões e identificador da Conta |
| Vercel Inc. | Hospedagem da aplicação web | Dados técnicos de acesso, como endereço IP registrado em logs de conexão |

6.2. Não há venda, aluguel ou cessão de dados pessoais a terceiros.

6.3. Dados podem ser divulgados por determinação legal ou judicial, ou para exercício regular de direitos.

## 7. Transferência internacional de dados

7.1. Os operadores indicados no item 6 mantêm infraestrutura fora do Brasil, o que pode implicar transferência internacional de dados.

7.2. A transferência observa o disposto nos artigos 33 a 36 da LGPD e ocorre com base em garantias contratuais de proteção de dados oferecidas por esses operadores.

## 8. Por quanto tempo guardamos

8.1. Dados de Conta: enquanto a Conta existir.

8.2. Projetos na nuvem: enquanto o Usuário não os excluir ou até o encerramento da Conta.

8.3. Após solicitação de exclusão, os dados são eliminados em até 30 dias, ressalvadas hipóteses de guarda obrigatória previstas em lei.

8.4. Registros técnicos de acesso podem ser mantidos pelo prazo de 6 meses, nos termos do art. 15 do Marco Civil da Internet.

## 9. Segurança

9.1. Adotamos medidas técnicas razoáveis para proteger os dados, incluindo autenticação por provedor especializado, transmissão criptografada por HTTPS e regras de acesso que restringem cada Usuário aos próprios projetos.

9.2. Nenhum sistema é integralmente imune a incidentes. Em caso de incidente de segurança relevante, os titulares afetados e a Autoridade Nacional de Proteção de Dados serão comunicados na forma do art. 48 da LGPD.

## 10. Direitos do titular

10.1. Nos termos do art. 18 da LGPD, o Usuário pode solicitar:

a) confirmação da existência de tratamento;

b) acesso aos dados;

c) correção de dados incompletos, inexatos ou desatualizados;

d) anonimização, bloqueio ou eliminação de dados desnecessários, excessivos ou tratados em desconformidade;

e) portabilidade dos dados a outro fornecedor, mediante requisição expressa;

f) eliminação dos dados tratados com base em consentimento;

g) informação sobre as entidades com as quais houve compartilhamento;

h) informação sobre a possibilidade de não fornecer consentimento e as consequências dessa negativa;

i) revogação do consentimento, quando essa for a base legal.

10.2. As solicitações devem ser enviadas para [E-MAIL DO ENCARREGADO] e serão respondidas em até 15 dias.

10.3. Para proteger o próprio titular, podemos solicitar confirmação de identidade antes de atender à solicitação.

## 11. Menores de idade

11.1. A Plataforma é destinada a pessoas maiores de 18 anos e não coleta intencionalmente dados de crianças ou adolescentes.

11.2. Caso seja identificado cadastro de menor de 18 anos, a Conta será encerrada e os dados eliminados.

## 12. Alterações desta política

12.1. Esta Política pode ser atualizada. A versão vigente é sempre a publicada na Plataforma, com a data de atualização.

12.2. Alterações relevantes serão comunicadas por e-mail ou por aviso na Plataforma.

## 13. Contato

Controlador: [RAZÃO SOCIAL OU NOME COMPLETO], CNPJ/CPF nº [CNPJ OU CPF], [ENDEREÇO COMPLETO].

Encarregado pelo Tratamento de Dados Pessoais: [NOME DO ENCARREGADO].

E-mail: [E-MAIL DO ENCARREGADO].
`,
};