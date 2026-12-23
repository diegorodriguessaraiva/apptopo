# 🏔️ Contenção de Encostas NBR

> ### ▶️ [ABRIR O APLICATIVO](https://diegorodriguessaraiva.github.io/apptopo/)
> Se o link acima ainda mostrar esta página, aguarde ~1 minuto (o GitHub Pages
> está republicando) e recarregue com **Ctrl+Shift+R**.

Aplicativo web que gera **anteprojetos de contenção de encostas** com base nas
**Normas Brasileiras (ABNT NBR)**, na **topografia do terreno** e no **projeto
que se deseja executar** no local.

O usuário envia dois documentos — **PDF, JPEG ou PNG**:

1. **Topografia do terreno** — planta topográfica, levantamento planialtimétrico ou foto da encosta;
2. **Projeto final desejado** — planta de implantação, projeto arquitetônico ou croqui.

O sistema então:

1. **Analisa os documentos com IA (Google Gemini — grátis)** — lê curvas de nível, cotas, escalas e
   legendas para estimar altura do desnível, inclinação, extensão, indícios de solo
   e de água, posição do projeto em relação ao talude e os níveis de risco da NBR 11682;
2. **Aplica um motor de engenharia determinístico** baseado nas NBRs — cálculo de
   empuxos (Rankine, com coesão, água e terrapleno inclinado), fatores de segurança
   exigidos, seleção e ranqueamento de soluções, pré-dimensionamento com ampliação
   automática da base e verificações de deslizamento, tombamento, excentricidade,
   tensões na base e capacidade de carga (só recomenda muros que atendem);
3. **Retorna um projeto de contenção completo** — solução recomendada e
   alternativas, verificações de estabilidade, plano de drenagem, investigações,
   etapas executivas, normas aplicáveis e **memorial descritivo** (IA). Além disso:
   - **Desenhos técnicos (SVG)**: corte cotado, planta de situação com a drenagem
     desenhada, detalhe de armação e detalhes das estruturas de drenagem;
   - **Solução desenhada sobre a sua própria planta anexada** (imagem PNG/JPEG):
     você clica sobre a planta para marcar o eixo da contenção e o app desenha a
     solução, a drenagem e o corte por cima da sua planta — com download em PNG;
   - **Dimensionamento estrutural** (concreto/aço — NBR 6118) com armadura;
   - **Memória de cálculo** passo a passo (empuxos, estabilidade, estrutural);
   - **Planilha de materiais** (quantitativos) com quantidades;
   - **Orçamento estimativo** com preços de referência padrão **EMOP-RJ (SCO)**,
     **BDI** sugerido e composição (Acórdão TCU 2.622/2013);
   - **Metodologia de cálculo** e **referências bibliográficas (ABNT NBR 6023)**,
     com a fonte de cada parâmetro geotécnico adotado.

   O relatório pode ser impresso/salvo em PDF ou baixado em JSON.

   > ⚠️ Os desenhos são **esquemáticos (sem escala)**, o dimensionamento é
   > **preliminar** e os preços são **indicativos** (substituir pela tabela EMOP
   > vigente). Tudo deve ser verificado e assinado por engenheiro habilitado (ART).

## Arquitetura

```
public/index.html   Interface web (formulário de upload + relatório imprimível)
server.js           API Express — POST /api/analisar (multipart) e GET /api/opcoes
lib/ai.js           Análise de visão com Google Gemini (extração estruturada + memorial)
lib/nbr.js          Motor de engenharia NBR (determinístico)
```

A decisão de engenharia é **sempre do motor determinístico** (`lib/nbr.js`); a IA
atua na **leitura dos documentos** (visão computacional com saída estruturada em
JSON Schema) e na **redação do memorial**. Parâmetros preenchidos manualmente no
formulário têm prioridade sobre os extraídos pela IA.

## Estabilidade global e modos Canadá

- **Estabilidade global** (`lib/estabilidade.js`): Bishop Simplificado com busca
  do círculo crítico e Spencer, para a situação atual e após a obra. O
  retaludamento é abatido até atingir o FS da NBR 11682.
- **Sondagem**: camadas com profundidade, tipo de solo ou γ/φ/c medidos
  (formulário, seção 5; na API, `camadas` em JSON).
- **Modo Canadá** (`lib/canada.js`, formulário seção 6, relatório em inglês
  para revisão de P.Eng.):
  - *Ontario*: limite de risco de erosão em vales confinados (MNR 2001/2002):
    erosão do pé + talude estável (3H:1V ou estudo geotécnico) = LTSTOS, + 6 m;
  - *British Columbia*: FS estático e pseudoestático (kh = 0,5·PGA) para a
    situação existente e proposta, com o Assurance Statement da EGBC.
  - Sem orçamento em reais nesse modo.

## Soluções de contenção do catálogo

| Solução | Norma específica | Faixa típica |
|---|---|---|
| Retaludamento + proteção superficial | NBR 11682 | até 15 m (requer espaço) |
| Muro de gravidade em gabiões | NBR 11682 / 6122 | até 6 m |
| Muro de gravidade em concreto ciclópico | NBR 11682 / 6122 | até 4 m |
| Muro de flexão em concreto armado | NBR 6118 / 6122 | 2–8 m |
| Solo grampeado | **NBR 16920-2:2021** | 3–20 m (cortes) |
| Cortina atirantada | **NBR 5629:2018** | 4–30 m |
| Solo reforçado (geossintéticos/terra armada) | **NBR 16920-1:2021** | 2–20 m (aterros) |
| Crib wall vegetado | NBR 11682 / 6122 | 1–6 m |

Fatores de segurança globais conforme a **tabela da NBR 11682:2009** (FS 1,2 a 1,5
em função dos níveis de segurança contra perda de vidas e danos materiais/ambientais).

## Como abrir o aplicativo

> **Importante:** a página inicial do repositório no GitHub mostra este README —
> isso é o comportamento normal do GitHub, que não executa aplicativos. Para
> usar o app, escolha uma das opções abaixo.

### Opção A — Versão web estática (sem instalar nada)

O aplicativo completo está em um único arquivo HTML que roda 100% no navegador,
gerado em **dois lugares**: `index.html` (raiz — atende o GitHub Pages
configurado na raiz do repositório) e `docs/index.html` (atende Pages
configurado na pasta `/docs`).

1. **GitHub Pages (já configurado):** abra
   **<https://diegorodriguessaraiva.github.io/apptopo/>**.
2. **Ou abra localmente:** baixe o repositório e dê dois cliques em
   `index.html`.

Nessa versão, o motor NBR roda no próprio navegador (modo determinístico sempre
funciona). Para a **análise por IA dos documentos**, crie uma chave **gratuita**
do Google Gemini em <https://aistudio.google.com/apikey> (sem cartão de crédito) e
informe-a no formulário — a chave fica apenas no seu navegador e as chamadas vão
diretamente para a API do Google.

Após alterar `web/app.html` ou `lib/nbr.js`, regenere com `npm run build:web`.

### Testes

`npm test` roda os testes do motor de cálculo (`test/nbr.test.js`), com exemplos
resolvidos à mão e a conta de cada um no comentário, para conferência técnica.

### Opção B — Servidor Node completo

Requisitos: Node.js ≥ 18.

```bash
npm install
cp .env.example .env   # e preencha GEMINI_API_KEY (grátis: aistudio.google.com/apikey)
npm start              # http://localhost:3000
```

Sem `GEMINI_API_KEY` o aplicativo roda em **modo determinístico**: a leitura de
plantas por IA fica inativa e os parâmetros devem ser informados no formulário —
o motor NBR e o relatório continuam funcionando normalmente.

## API

`POST /api/analisar` — `multipart/form-data`:

| Campo | Tipo | Descrição |
|---|---|---|
| `topografia` | arquivo | PDF/JPEG/PNG da topografia (máx. 25 MB) |
| `projeto` | arquivo | PDF/JPEG/PNG do projeto desejado (máx. 25 MB) |
| `alturaTalude_m`, `inclinacaoTalude_graus`, `extensao_m` | número | opcionais — prioridade sobre a IA |
| `inclinacaoTerrapleno_graus` | número | inclinação do terreno **atrás** da contenção após a obra (0 = plano, padrão). Não confundir com a inclinação atual da encosta |
| `situacao` | `corte` \| `aterro` \| `natural` | opcional |
| `tipoSolo` | chave do catálogo de solos | opcional |
| `usoPrevisto`, `sobrecargaAdicional_kPa`, `profundidadeNA_m` | — | opcionais |
| `aguaPresente`, `espacoDisponivel`, `acessoRestrito` | `sim`/`true` | opcionais |
| `riscoVidas`, `riscoMateriais` | `alto` \| `medio` \| `baixo` | níveis NBR 11682 |
| `descricao` | texto | contexto adicional para a IA |
| `camadas` | JSON | sondagem: `[{"profundidadeBase_m":4,"tipoSolo":"silte"},{"gamma":21,"phi":33,"coesao":5}]` |
| `jurisdicao` | `BR` \| `CA-ON` \| `CA-BC` | modo do relatório |
| `fsAlvo`, `usoSoloOntario`, `distanciaRioPe_m`, `larguraLeito_m`, `erosaoPeManual_m`, `erosaoAtiva` | — | modo Ontário |
| `inclinacaoProposta_graus`, `pga_g` | número | modo BC |

Resposta: JSON com `leituraIA`, `projeto` (anteprojeto completo do motor NBR),
`memorial` (Markdown) e `statusIA`.

## ⚠️ Aviso legal

O resultado é um **estudo preliminar (anteprojeto)** gerado automaticamente.
**Não substitui projeto executivo** elaborado por engenheiro civil/geotécnico
habilitado, com investigação geotécnica (NBR 6484), análise de estabilidade
global (NBR 11682) e emissão de ART/TRT (Lei 5.194/66). Os parâmetros de solo
adotados são valores típicos de referência e devem ser confirmados por ensaios.
