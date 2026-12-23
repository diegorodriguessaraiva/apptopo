/**
 * Geometria numérica das soluções de contenção — fonte única de dimensões,
 * usada pelos desenhos (SVG), pelo dimensionamento estrutural e pelos
 * quantitativos, garantindo coerência entre todos os produtos do projeto.
 *
 * As fórmulas espelham o pré-dimensionamento de lib/nbr.js. Todas as dimensões
 * em metros. `H` é a altura do desnível a conter.
 */

'use strict';

function r2(x) { return Math.round(x * 100) / 100; }

/**
 * @param {string} chave  Solução (muro-flexao, muro-gravidade-gabiao, ...)
 * @param {number} H      Altura da contenção (m)
 * @param {string} soloChave  Classe de solo (para inclinações de retaludamento)
 * @returns {object} dimensões numéricas específicas da solução
 */
function dimensoes(chave, H, soloChave, opcoes = {}) {
  // opcoes.base: largura da base (ou comprimento dos reforços / largura do
  // crib wall) já ampliada pelo dimensionamento automático de lib/nbr.js.
  const B0 = opcoes.base;
  switch (chave) {
    case 'muro-gravidade-gabiao': {
      const base = B0 || Math.max(0.5 * H, 1.0);
      return {
        H: r2(H),
        base: r2(base),
        camadas: Math.ceil(H / 1.0),
        alturaCamada: 1.0,
        recuo: 0.5,
        larguraMinCamada: 1.0,
        embutimento: r2(Math.max(0.3, H * 0.1)),
        inclinacaoFaceGraus: 6
      };
    }
    case 'muro-gravidade-concreto': {
      return {
        H: r2(H),
        base: r2(B0 || Math.max(0.45 * H, 0.8)),
        topo: r2(Math.max(0.3, 0.14 * H)),
        embutimento: r2(Math.max(0.4, H * 0.12))
      };
    }
    case 'muro-flexao': {
      const base = B0 || Math.max(0.55 * H, 1.2);
      return {
        H: r2(H),
        base: r2(base),
        ponta: r2(base / 3),
        talao: r2(2 * base / 3),
        espHasteTopo: 0.20,
        espHasteBase: r2(Math.max(0.25, H / 10)),
        espSapata: r2(Math.max(0.30, H / 10)),
        embutimento: r2(Math.max(0.6, H * 0.12)),
        dente: H > 4 ? 0.5 : 0.3,
        contrafortes: H > 6
      };
    }
    case 'solo-grampeado': {
      return {
        H: r2(H),
        Lgrampo: r2(Math.max(0.7 * H, 3)),
        linhas: Math.ceil(H / 1.5),
        malhaH: 1.5,
        malhaV: 1.5,
        perfuracaoMM: 100,
        inclinacaoGrausGrampo: 12,
        espFace: 0.10
      };
    }
    case 'cortina-atirantada': {
      const linhas = opcoes.linhas || Math.max(1, Math.round(H / 2.5));
      return {
        H: r2(H),
        espParede: r2(Math.max(0.25, H / 25)),
        linhas,
        espV: r2(H / linhas),
        espH: 2.5,
        comprimentoLivre: 3,
        bulbo: 8,
        inclinacaoGrausTirante: 20
      };
    }
    case 'solo-reforcado': {
      return {
        H: r2(H),
        Lreforco: r2(B0 || Math.max(0.7 * H, 2.5)),
        espV: 0.5,
        embutimento: r2(Math.max(0.45, H * 0.1)),
        camadas: Math.ceil(H / 0.5)
      };
    }
    case 'retaludamento': {
      const argiloso = (soloChave || '').startsWith('argila');
      return {
        H: r2(H),
        inclV: 1,
        inclH: opcoes.inclH || (argiloso ? 2 : 1.5),
        alturaBanco: 5,
        larguraBerma: 2.0,
        numeroBancos: Math.max(1, Math.ceil(H / 5))
      };
    }
    case 'crib-wall-vegetado': {
      return {
        H: r2(H),
        largura: r2(B0 || Math.max(1.0, 0.5 * H)),
        inclinacaoFace: 0.35,
        embutimento: r2(Math.max(0.3, H * 0.1))
      };
    }
    default:
      return { H: r2(H) };
  }
}

const __api = { dimensoes, r2 };
if (typeof module !== 'undefined' && module.exports) module.exports = __api;
if (typeof window !== 'undefined') window.GEO = __api;
