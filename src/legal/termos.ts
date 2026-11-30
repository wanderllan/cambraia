// src/legal/termos.ts
// ATENÇÃO: os campos entre colchetes são para preencher. Enquanto estiverem
// visíveis na página publicada, o documento não está finalizado.
// Ao corrigir aqui, corrija também o arquivo Termos-de-Uso-Cambraia.docx —
// senão as duas versões divergem.

import type { DocumentoLegal } from "@/legal/documento";

export const TERMOS: DocumentoLegal = {
  titulo: "Termos de Uso",
  atualizadoEm: "29 de novembro de 2026",
  texto: `
## 1. Aceitação

Estes Termos de Uso regulam o acesso e a utilização do Cambraia ("Plataforma"), aplicação web de edição de imagens operada por [RAZÃO SOCIAL OU NOME COMPLETO], inscrita no CNPJ/CPF sob nº [CNPJ OU CPF], com sede em [ENDEREÇO COMPLETO].

Ao criar uma conta, acessar ou utilizar a Plataforma, o usuário ("Usuário") declara ter lido, compreendido e concordado integralmente com estes Termos e com a Política de Privacidade, que é parte integrante deste documento. Caso não concorde com qualquer disposição, o Usuário não deve utilizar a Plataforma.

## 2. Definições

2.1. Plataforma: o aplicativo Cambraia, acessível por navegador web no endereço [ENDEREÇO DO SITE].

2.2. Conta: registro individual do Usuário, composto por endereço de e-mail e senha.

2.3. Conteúdo do Usuário: imagens, camadas, máscaras, receitas de edição e demais arquivos inseridos ou produzidos pelo Usuário.

2.4. Receita: conjunto ordenado de instruções de edição (ajustes, opacidade, visibilidade e transformações) que descreve o tratamento aplicado a uma imagem e permite reaplicá-lo a outras imagens.

2.5. Projeto na nuvem: registro que contém a receita de edição, o nome e as dimensões de um projeto, associado à Conta do Usuário.

## 3. Descrição do serviço

3.1. O Cambraia é um editor de imagens que funciona integralmente no navegador. O processamento das imagens ocorre no próprio dispositivo do Usuário.

3.2. A Plataforma oferece edição por camadas, ajustes de exposição, contraste, saturação e nitidez, ferramentas de máscara, transformação de camadas, exportação e o recurso de receita.

3.3. Usuários com Conta podem salvar Projetos na nuvem. Nessa hipótese, são armazenados exclusivamente a receita de edição, o nome e as dimensões do projeto e o identificador da Conta. As imagens não são transmitidas aos servidores da Plataforma.

3.4. A Plataforma não constitui serviço de armazenamento, arquivo, backup ou preservação de imagens.

## 4. Conta

4.1. A criação de Conta exige endereço de e-mail válido e senha de, no mínimo, seis caracteres.

4.2. O Usuário é integralmente responsável pela veracidade dos dados informados e pela guarda de suas credenciais.

4.3. É vedado compartilhar a Conta com terceiros, bem como criar Conta em nome de outra pessoa sem autorização expressa.

4.4. A Plataforma é destinada a pessoas maiores de 18 anos, com plena capacidade civil.

4.5. O Usuário pode solicitar a redefinição de senha pelo próprio endereço de e-mail cadastrado.

## 5. Uso aceitável

5.1. É expressamente vedado ao Usuário:

a) violar legislação vigente ou direitos de terceiros;

b) editar, armazenar ou divulgar conteúdo ilícito, ofensivo, discriminatório ou que viole direitos autorais, de imagem, de privacidade ou de personalidade de terceiros;

c) acessar, tentar acessar ou manipular dados de outras Contas;

d) burlar limites técnicos, sobrecarregar a infraestrutura, automatizar requisições de forma abusiva ou empregar meios de engenharia reversa com finalidade de exploração;

e) utilizar a Plataforma para distribuir código malicioso;

f) revender, sublicenciar ou explorar comercialmente o acesso à Plataforma sem autorização escrita.

5.2. A responsabilidade pelo Conteúdo do Usuário é exclusivamente do Usuário, que responde por eventuais reclamações de terceiros decorrentes desse conteúdo.

## 6. Conteúdo do usuário e direitos

6.1. O Usuário mantém integralmente os direitos sobre as imagens e sobre o Conteúdo do Usuário.

6.2. Ao salvar um Projeto na nuvem, o Usuário concede à Plataforma licença limitada, não exclusiva, revogável e gratuita para armazenar e processar os dados estritamente necessários à prestação do serviço.

6.3. O Usuário declara possuir os direitos e autorizações necessários sobre as imagens que edita, inclusive quanto a pessoas retratadas, quando exigível.

6.4. A Plataforma não utiliza imagens de Usuários para treinamento de modelos de inteligência artificial, nem para fins publicitários ou de divulgação.

## 7. Armazenamento local e ausência de backup

7.1. As imagens e o trabalho em andamento são guardados no armazenamento local do navegador (IndexedDB) do dispositivo do Usuário.

7.2. Esse armazenamento pode ser apagado pelo próprio navegador, por limpeza de dados, pelo uso de janela de navegação privada, por troca de dispositivo ou por falha do equipamento.

7.3. A Plataforma não realiza backup, cópia de segurança ou recuperação de imagens. O Usuário deve exportar e guardar seus arquivos por conta própria.

7.4. A Plataforma não se responsabiliza por perda de trabalho decorrente das hipóteses previstas neste item 7.

## 8. Planos e cobrança

8.1. O uso atual da Plataforma é gratuito.

8.2. Caso sejam criados planos pagos, o Usuário será previamente informado sobre condições, preços e forma de cancelamento, e nenhuma cobrança ocorrerá sem manifestação expressa do Usuário.

8.3. Eventuais tributos e encargos serão aplicados conforme a legislação vigente.

## 9. Disponibilidade

9.1. A Plataforma é fornecida no estado em que se encontra e conforme disponibilidade.

9.2. A Plataforma pode suspender, alterar ou descontinuar funcionalidades, com aviso prévio razoável sempre que possível.

9.3. Não há garantia de disponibilidade ininterrupta, de ausência de erros ou de compatibilidade com todos os navegadores e dispositivos.

## 10. Limitação de responsabilidade

10.1. Na máxima extensão permitida pela legislação, a Plataforma não responde por danos indiretos, lucros cessantes, perda de oportunidade ou perda de dados decorrentes de caso fortuito, força maior, falha de serviços de terceiros utilizados na operação (provedores de hospedagem e de autenticação) ou uso indevido da Plataforma.

10.2. Nenhuma disposição destes Termos limita direitos assegurados ao consumidor pela Lei nº 8.078/1990, nem exclui responsabilidade por dolo ou culpa grave.

## 11. Suspensão e encerramento

11.1. A Plataforma pode suspender ou encerrar Contas que violem estes Termos, mediante comunicação.

11.2. O Usuário pode solicitar o encerramento de sua Conta por meio do endereço [E-MAIL DE CONTATO].

11.3. Encerrada a Conta, os dados armazenados na nuvem serão eliminados conforme a Política de Privacidade.

## 12. Propriedade intelectual da plataforma

12.1. O código-fonte, a marca, o nome, os textos, os elementos visuais e a documentação da Plataforma pertencem a [RAZÃO SOCIAL OU NOME COMPLETO], protegidos pela Lei nº 9.610/1998 e pela Lei nº 9.279/1996.

12.2. É vedada a reprodução, distribuição, modificação ou criação de obra derivada sem autorização escrita.

## 13. Alterações destes termos

13.1. Estes Termos podem ser alterados a qualquer tempo. A versão vigente é sempre a publicada na Plataforma, acompanhada da data de atualização.

13.2. Alterações relevantes serão comunicadas por e-mail ou por aviso na Plataforma. O uso continuado após a publicação implica concordância com a nova versão.

## 14. Legislação aplicável e foro

14.1. Estes Termos são regidos pelas leis brasileiras, em especial pela Lei nº 13.709/2018 (LGPD), pela Lei nº 12.965/2014 (Marco Civil da Internet), pela Lei nº 8.078/1990 (Código de Defesa do Consumidor) e pela Lei nº 10.406/2002 (Código Civil).

14.2. Fica eleito o foro do domicílio do Usuário consumidor para dirimir eventuais controvérsias.

## 15. Contato

[RAZÃO SOCIAL OU NOME COMPLETO], CNPJ/CPF nº [CNPJ OU CPF], com sede em [ENDEREÇO COMPLETO].

E-mail de contato: [E-MAIL DE CONTATO].

Encarregado pelo Tratamento de Dados Pessoais: [NOME DO ENCARREGADO] — [E-MAIL DO ENCARREGADO].
`,
};